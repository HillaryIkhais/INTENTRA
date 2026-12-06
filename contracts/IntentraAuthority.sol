// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

interface IERC721 {
    function balanceOf(address owner) external view returns (uint256);
    function ownerOf(uint256 tokenId) external view returns (address);
}

/**
 * @title IntentraAuthority
 * @dev Recursive non-escalating authority for AI agents on BNB Chain.
 *
 * Port of the INTENTRA NEAR contract (recursive capability attenuation,
 * aggregate budget reservation, transitive revocation, vault accounting)
 * to BNB Chain, with Agent ID (ERC-721) integrated into the authorization
 * path so only human-backed agents can hold capabilities.
 *
 * Core invariant: a child capability is always a strict subset of its
 * parent, and the sum of all direct child allocations plus the parent's
 * own spending can never exceed the parent's maximum authority.
 *
 * The double-commitment failure: a parent can appear to have enough budget
 * to spend, but may have already reserved that budget for children.
 * INTENTRA prevents this at the contract boundary, recursively.
 */
contract IntentraAuthority {
    error UnauthorizedSigner();
    error UnauthorizedDelegate();
    error AuthorityEscalation();
    error BudgetReservation();
    error VaultExhausted();
    error DepthExceeded();
    error Expired();
    error RevokedLineage();
    error PolicyViolation();
    error Replay();
    error InvalidRequest();
    error NotFound();
    error ExecutionFailed();
    error NotAccepted();
    error AlreadyAccepted();
    error AgentIdRequired();

    // -----------------------------------------------------------------------
    // Constants
    // -----------------------------------------------------------------------
    uint256 public constant MAX_DEPTH = 64;
    uint256 public constant CALLBACK_GAS = 25_000_000_000_000;

    // -----------------------------------------------------------------------
    // Enums / structs
    // -----------------------------------------------------------------------
    enum ExecutionStatus { Pending, Completed, Failed }

    struct Capability {
        uint256 id;
        uint256 parentId; // 0 for roots
        uint256 rootId;   // equals id for roots
        address agent;
        uint256 depth;
        uint256 maxTotal;
        uint256 maxPerAction;
        uint256 totalSpent;
        uint256 totalAllocated;
        string[] allowedActions;      // dynamic: list of allowed action strings
        string[] allowedAssets;       // dynamic: list of allowed asset strings
        string[] prohibitedActions;
        address[] allowedRecipients; // empty = no restriction
        bool canDelegate;
        uint256 expiresAt;           // 0 = no expiry
        bool revoked;
        string revocationReason;
        uint256 createdAt;
        /**
         * A delegated capability is PROPOSED, not granted. The child agent
         * must hold an Agent ID and must explicitly accept before it can
         * spend, delegate, or be considered part of a live lineage.
         *
         * Roots are accepted at grant time (the owner grants directly to an
         * Agent ID holder), so this is always true for parentId == 0.
         */
        bool accepted;
        uint256 acceptedAt;
    }

    struct Execution {
        uint256 id;
        uint256 capabilityId;
        address agent;
        address recipient;
        uint256 amount;
        string requestId;
        ExecutionStatus status;
        uint256 createdAt;
    }

    // -----------------------------------------------------------------------
    // State
    // -----------------------------------------------------------------------
    address public owner;
    uint256 public nextCapabilityId;
    uint256 public nextExecutionId;

    mapping(uint256 => Capability) public capabilities;
    mapping(uint256 => Execution) public executions;
    mapping(uint256 => uint256[]) public executionIds; // capabilityId => [execution ids]
    mapping(string => uint256) public executedRequests; // requestId => execution id
    mapping(uint256 => uint256[]) public children;      // parentId => [child ids]

    // Vault accounting
    mapping(uint256 => uint256) public rootOutstanding; // rootId => unspent authority
    mapping(uint256 => uint256) public rootPending;     // rootId => in-flight amount
    uint256[] public rootIds;                           // all roots ever issued
    uint256 public vaultCommitted;
    uint256 public liveRootCount;

    // Subtree spending: aggregate amount spent by this capability and all
    // descendants. Used to compute the genuinely unspent authority when a
    // non-root capability is revoked, so that money already spent downstream
    // is never reallocated upstream.
    mapping(uint256 => uint256) public subtreeSpent;

    // Agent ID integration
    address public agentIdNFT; // ERC-721 contract address

    // -----------------------------------------------------------------------
    // Events
    // -----------------------------------------------------------------------
    event Grant(uint256 indexed capabilityId, address agent, uint256 maxTotal);
    event Delegate(
        uint256 indexed capabilityId,
        uint256 indexed parentId,
        address agent,
        uint256 maxTotal
    );
    event Execute(
        uint256 indexed executionId,
        uint256 indexed capabilityId,
        address agent,
        address recipient,
        uint256 amount,
        string requestId
    );
    event Settle(uint256 indexed executionId, bool success);
    event Revoke(uint256 indexed capabilityId, string reason);
    event Deposit(address indexed from, uint256 amount);
    event DelegationAccepted(uint256 indexed capabilityId, address indexed agent, uint256 amount);

    // -----------------------------------------------------------------------
    // Modifiers
    // -----------------------------------------------------------------------
    modifier onlyOwner() {
        if (msg.sender != owner) revert UnauthorizedSigner();
        _;
    }

    modifier onlyAgent(uint256 capabilityId) {
        Capability storage cap = capabilities[capabilityId];
        if (msg.sender != cap.agent) revert UnauthorizedSigner();
        _;
    }

    modifier onlyRootOwnerOrAncestor(uint256 capabilityId) {
        Capability storage cap = capabilities[capabilityId];
        bool authorized = msg.sender == owner;
        if (!authorized) {
            uint256 cursor = capabilityId;
            uint256 hops = 0;
            while (cursor != 0 && hops <= MAX_DEPTH) {
                Capability storage cur = capabilities[cursor];
                if (msg.sender == cur.agent) {
                    authorized = true;
                    break;
                }
                cursor = cur.parentId;
                hops++;
            }
            if (hops > MAX_DEPTH) revert DepthExceeded();
        }
        if (!authorized) revert UnauthorizedDelegate();
        _;
    }

    // -----------------------------------------------------------------------
    // Constructor / init
    // -----------------------------------------------------------------------
    constructor(address _agentIdNFT) {
        owner = msg.sender;
        agentIdNFT = _agentIdNFT;
        nextCapabilityId = 1;
        nextExecutionId = 1;
        vaultCommitted = 0;
        liveRootCount = 0;
    }

    // -----------------------------------------------------------------------
    // Payable deposit (fund the vault)
    // -----------------------------------------------------------------------
    receive() external payable {
        emit Deposit(msg.sender, msg.value);
    }

    function deposit() external payable {
        emit Deposit(msg.sender, msg.value);
    }

    // -----------------------------------------------------------------------
    // grant_root — owner creates the root capability
    // -----------------------------------------------------------------------
    function grantRoot(
        address agent,
        uint256 maxTotal,
        uint256 maxPerAction,
        string[] calldata allowedActions,
        string[] calldata allowedAssets,
        string[] calldata prohibitedActions,
        address[] calldata allowedRecipients,
        bool canDelegate,
        uint256 expiresAt
    ) external onlyOwner returns (uint256) {
        require(maxTotal > 0, "INVALID: max_total must be > 0");
        require(maxPerAction > 0 && maxPerAction <= maxTotal, "INVALID: max_per_action");
        require(allowedActions.length > 0, "INVALID: allowed_actions empty");
        require(allowedAssets.length > 0, "INVALID: allowed_assets empty");

        // Identity gate: a team authority can only be created for an agent
        // that actually holds an Agent ID. This is checked against the
        // ERC-721 registry passed in at construction — on BNB Chain that is
        // the SPACE ID Agent ID collection.
        require(_isAgentIDHolder(agent), "AGENT_ID: agent does not hold an Agent ID");

        // No action both allowed and prohibited
        for (uint256 i = 0; i < allowedActions.length; i++) {
            for (uint256 j = 0; j < prohibitedActions.length; j++) {
                require(
                    keccak256(abi.encodePacked(allowedActions[i])) !=
                        keccak256(abi.encodePacked(prohibitedActions[j])),
                    "INVALID: action both allowed and prohibited"
                );
            }
        }

        if (expiresAt != 0) require(expiresAt > block.timestamp, "INVALID: expiry in past");

        // Sweep expired roots
        _sweepExpiredRoots();

        // Vault accounting: aggregate root authority cannot exceed vault balance
        uint256 liquid = address(this).balance;
        uint256 available = liquid > vaultCommitted ? liquid - vaultCommitted : 0;
        require(maxTotal <= available, "VAULT: root exceeds available authority");

        uint256 id = nextCapabilityId++;
        capabilities[id] = Capability({
            id: id,
            parentId: 0,
            rootId: id,
            agent: agent,
            depth: 0,
            maxTotal: maxTotal,
            maxPerAction: maxPerAction,
            totalSpent: 0,
            totalAllocated: 0,
            allowedActions: allowedActions,
            allowedAssets: allowedAssets,
            prohibitedActions: prohibitedActions,
            allowedRecipients: allowedRecipients,
            canDelegate: canDelegate,
            expiresAt: expiresAt,
            revoked: false,
            revocationReason: "",
            createdAt: block.timestamp,
            // A root is granted directly by the owner to an Agent ID holder,
            // so it is live immediately.
            accepted: true,
            acceptedAt: block.timestamp
        });

        rootOutstanding[id] = maxTotal;
        rootIds.push(id);
        vaultCommitted += maxTotal;
        liveRootCount++;

        emit Grant(id, agent, maxTotal);
        return id;
    }

    // -----------------------------------------------------------------------
    // delegate — parent creates an attenuated child
    // -----------------------------------------------------------------------
    function delegate(
        uint256 parentId,
        address childAgent,
        uint256 maxTotal,
        uint256 maxPerAction,
        string[] calldata allowedActions,
        string[] calldata allowedAssets,
        string[] calldata prohibitedActions,
        address[] calldata allowedRecipients,
        bool canDelegate,
        uint256 expiresAt
    ) external onlyAgent(parentId) returns (uint256) {
        Capability storage parent = capabilities[parentId];
        require(parent.agent == msg.sender, "UNAUTHORIZED: only parent agent can delegate");
        require(parent.canDelegate, "UNAUTHORIZED: parent cannot delegate");
        require(parent.depth < MAX_DEPTH - 1, "DEPTH: max depth exceeded");
        require(_checkUsable(parentId), "REVOKED_LINEAGE: parent capability is not usable");

        // Identity gate on the CHILD: a delegation can only be proposed to
        // an agent that already holds an Agent ID.
        require(_isAgentIDHolder(childAgent), "AGENT_ID: child agent does not hold an Agent ID");

        _validateAttenuation(
            parent,
            maxTotal,
            maxPerAction,
            allowedActions,
            allowedAssets,
            prohibitedActions,
            allowedRecipients,
            canDelegate,
            expiresAt
        );

        // Aggregate reservation: spent + allocated + child <= max_total
        uint256 newAllocated = parent.totalAllocated + maxTotal;
        require(
            parent.totalSpent + newAllocated <= parent.maxTotal,
            "BUDGET_RESERVATION: would exceed parent max_total"
        );

        uint256 id = nextCapabilityId++;
        capabilities[id] = Capability({
            id: id,
            parentId: parentId,
            rootId: parent.rootId,
            agent: childAgent,
            depth: parent.depth + 1,
            maxTotal: maxTotal,
            maxPerAction: maxPerAction,
            totalSpent: 0,
            totalAllocated: 0,
            allowedActions: allowedActions,
            allowedAssets: allowedAssets,
            prohibitedActions: prohibitedActions,
            allowedRecipients: allowedRecipients,
            canDelegate: canDelegate,
            expiresAt: expiresAt,
            revoked: false,
            revocationReason: "",
            createdAt: block.timestamp,
            // Proposed, not granted. The child must accept it onchain.
            accepted: false,
            acceptedAt: 0
        });

        parent.totalAllocated = newAllocated;
        capabilities[parentId] = parent;

        children[parentId].push(id);

        emit Delegate(id, parentId, childAgent, maxTotal);
        return id;
    }

    // -----------------------------------------------------------------------
    // acceptDelegation — the child agent accepts a proposed delegation
    // -----------------------------------------------------------------------
    /**
     * @notice Accept a delegation proposed to `msg.sender`.
     *
     * A delegation is a PROPOSAL until the named child accepts it. This is
     * what makes the delegation tree a real agreement rather than a
     * unilateral grant: the child must hold an Agent ID, must be the exact
     * address the delegation names, and must transact to take it up.
     *
     * Until this happens the capability is not usable — it cannot spend,
     * cannot delegate, and does not keep a lineage alive.
     */
    function acceptDelegation(uint256 capabilityId) external returns (uint256) {
        Capability storage cap = capabilities[capabilityId];
        require(cap.id != 0, "NOT_FOUND: unknown capability");
        require(cap.agent == msg.sender, "UNAUTHORIZED: only the named child may accept");
        require(cap.parentId != 0, "INVALID: root capabilities are granted, not accepted");
        require(!cap.accepted, "ALREADY_ACCEPTED: delegation already accepted");

        // Identity is re-checked at acceptance, not only at proposal time.
        require(_isAgentIDHolder(msg.sender), "AGENT_ID: agent does not hold an Agent ID");

        // The parent chain must still be live at the moment of acceptance.
        // This capability itself is allowed to be un-accepted here — that is
        // the state it is in until this very call.
        require(_checkLineage(capabilityId, false), "REVOKED_LINEAGE: delegation is no longer live");

        cap.accepted = true;
        cap.acceptedAt = block.timestamp;
        capabilities[capabilityId] = cap;

        emit DelegationAccepted(capabilityId, msg.sender, cap.maxTotal);
        return capabilityId;
    }

    // -----------------------------------------------------------------------
    // executeTransfer — authorized transfer from capability
    // -----------------------------------------------------------------------
    function executeTransfer(
        uint256 capabilityId,
        uint256 amount,
        address recipient,
        string calldata requestId
    ) external onlyAgent(capabilityId) returns (uint256) {
        Capability storage cap = capabilities[capabilityId];
        require(amount > 0, "INVALID: amount must be > 0");
        require(
            executedRequests[requestId] == 0,
            "REPLAY: request_id already used"
        );
        // Identity is enforced at execution too: an agent that lost its
        // Agent ID cannot keep spending.
        require(_isAgentIDHolder(msg.sender), "AGENT_ID: agent does not hold an Agent ID");
        require(_checkUsable(capabilityId), "REVOKED_LINEAGE: capability is not usable");

        _authorizeAction(cap, "transfer", "NATIVE", amount, recipient);

        // Reserve spend before external effect
        // Record spending against this capability and all ancestors so that
        // revocation releases only genuinely unspent authority.
        subtreeSpent[capabilityId] += amount;
        uint256 cursor = cap.parentId;
        uint256 hops = 0;
        while (cursor != 0 && hops <= MAX_DEPTH) {
            subtreeSpent[cursor] += amount;
            cursor = capabilities[cursor].parentId;
            hops++;
        }
        cap.totalSpent += amount;
        capabilities[capabilityId] = cap;

        // Vault accounting: move from root outstanding to pending
        uint256 rootId = cap.rootId;
        require(rootOutstanding[rootId] >= amount, "VAULT: root outstanding underflow");
        rootOutstanding[rootId] -= amount;
        rootPending[rootId] += amount;

        uint256 executionId = nextExecutionId++;
        executions[executionId] = Execution({
            id: executionId,
            capabilityId: capabilityId,
            agent: cap.agent,
            recipient: recipient,
            amount: amount,
            requestId: requestId,
            status: ExecutionStatus.Pending,
            createdAt: block.timestamp
        });
        executionIds[capabilityId].push(executionId);
        executedRequests[requestId] = executionId;

        emit Execute(executionId, capabilityId, cap.agent, recipient, amount, requestId);

        // Execute real BNB transfer to recipient
        (bool sent,) = recipient.call{value: amount}("");
        require(sent, "TRANSFER_FAILED: BNB transfer to recipient failed");

        // Mark execution completed via settlement
        _settle(executionId, true);

        return executionId;
    }

    // -----------------------------------------------------------------------
    // _settle — internal settlement
    // -----------------------------------------------------------------------
    function _settle(uint256 executionId, bool success) internal {
        Execution storage exec = executions[executionId];
        require(exec.status == ExecutionStatus.Pending, "REPLAY: callback already processed");

        uint256 rootId = capabilities[exec.capabilityId].rootId;

        // Settle pending bucket
        require(rootPending[rootId] >= exec.amount, "VAULT: pending underflow");
        rootPending[rootId] -= exec.amount;

        if (success) {
            exec.status = ExecutionStatus.Completed;
            vaultCommitted -= exec.amount; // consumed
        } else {
            exec.status = ExecutionStatus.Failed;
            // Refund reservation to capability
            capabilities[exec.capabilityId].totalSpent -= exec.amount;
            // Return to root outstanding if root still live
            if (rootOutstanding[rootId] != 0 || rootIds.length > 0) {
                rootOutstanding[rootId] += exec.amount;
            } else {
                vaultCommitted -= exec.amount; // root released, return to free pool
            }
            delete executedRequests[exec.requestId];
        }

        emit Settle(executionId, success);
    }

    // -----------------------------------------------------------------------
    // revoke — invalidate a capability (transitively affects descendants)
    // -----------------------------------------------------------------------
    function revoke(uint256 capabilityId, string calldata reason) external onlyRootOwnerOrAncestor(capabilityId) {
        Capability storage cap = capabilities[capabilityId];
        require(!cap.revoked, "INVALID: already revoked");

        bool wasRoot = cap.parentId == 0;
        cap.revoked = true;
        cap.revocationReason = reason;
        capabilities[capabilityId] = cap;

        if (wasRoot) {
            _releaseRoot(capabilityId);
        } else {
            // Release child's unused allocation back to parent so the parent
            // can re-delegate it to another child. Unspent is computed against
            // subtree spending (this capability plus all descendants), so
            // money already consumed downstream is never reallocated upstream.
            Capability storage parent = capabilities[cap.parentId];
            uint256 unspent = cap.maxTotal > subtreeSpent[capabilityId]
                ? cap.maxTotal - subtreeSpent[capabilityId]
                : 0;
            if (unspent > 0) {
                parent.totalAllocated -= unspent;
                capabilities[cap.parentId] = parent;
            }
        }

        // Revoke all descendants transitively
        for (uint256 i = 0; i < children[capabilityId].length; i++) {
            _revoke(children[capabilityId][i], "Ancestor revoked");
        }

        emit Revoke(capabilityId, reason);
    }

    /**
     * @dev Internal transitive revocation used by revoke(). Marks a descendant
     * revoked and recurses into its own children. Does not release allocation
     * (that is handled only at the direct-child boundary by revoke() above).
     */
    function _revoke(uint256 capabilityId, string memory reason) internal {
        Capability storage cap = capabilities[capabilityId];
        if (cap.revoked) return;

        cap.revoked = true;
        cap.revocationReason = reason;
        capabilities[capabilityId] = cap;

        for (uint256 i = 0; i < children[capabilityId].length; i++) {
            _revoke(children[capabilityId][i], "Ancestor revoked");
        }
    }

    // -----------------------------------------------------------------------
    // Agent ID integration
    // -----------------------------------------------------------------------
    /**
     * @dev Check whether an address holds at least one valid Agent ID token
     * by querying the official Agent ID ERC-721 contract's balanceOf.
     */
    function isAgentIDHolder(address agent) external view returns (bool) {
        return _isAgentIDHolder(agent);
    }

    /**
     * @dev Internal form of the Agent ID check, used by every enforcement
     * point inside this contract (grant, delegate, accept, execute).
     */
    function _isAgentIDHolder(address agent) internal view returns (bool) {
        if (agentIdNFT == address(0)) return false;
        return IERC721(agentIdNFT).balanceOf(agent) > 0;
    }

    /**
     * @dev Verify that an address holds a valid Agent ID token by checking
     * the official ERC-721 contract. No local registration needed — the
     * Agent ID contract is the source of truth.
     */
    function verifyAgentID(address agent) external view returns (bool) {
        if (agentIdNFT == address(0)) return false;
        return IERC721(agentIdNFT).balanceOf(agent) > 0;
    }

    // -----------------------------------------------------------------------
    // Views
    // -----------------------------------------------------------------------
    function getCapability(uint256 id) external view returns (
        uint256 id_,
        uint256 parentId,
        uint256 rootId,
        address agent,
        uint256 depth,
        uint256 maxTotal,
        uint256 maxPerAction,
        uint256 totalSpent,
        uint256 totalAllocated,
        bool canDelegate,
        uint256 expiresAt,
        bool revoked,
        bool accepted,
        uint256 acceptedAt
    ) {
        Capability storage c = capabilities[id];
        return (
            c.id, c.parentId, c.rootId, c.agent, c.depth, c.maxTotal,
            c.maxPerAction, c.totalSpent, c.totalAllocated,
            c.canDelegate, c.expiresAt, c.revoked, c.accepted, c.acceptedAt
        );
    }

    /**
     * @notice Returns the aggregate amount spent by this capability and all
     * of its descendants. Used to compute genuinely unspent authority on
     * revocation.
     */
    function getSubtreeSpent(uint256 id) external view returns (uint256) {
        return subtreeSpent[id];
    }

    /**
     * @notice The chain of capabilities from `id` up to its root.
     * @dev Returns exactly the ancestors that exist — the array is sized to
     *      the real count, not to the maximum depth, so a caller reading
     *      `lineage` never sees padding zeros.
     */
    function getLineage(uint256 id) external view returns (uint256[] memory) {
        uint256[] memory lineage = new uint256[](MAX_DEPTH + 2);
        uint256 count = 0;
        uint256 cursor = id;
        while (cursor != 0 && count <= MAX_DEPTH) {
            lineage[count++] = cursor;
            cursor = capabilities[cursor].parentId;
        }
        // Trim to the actual count.
        uint256[] memory trimmed = new uint256[](count);
        for (uint256 i = 0; i < count; i++) trimmed[i] = lineage[i];
        return trimmed;
    }

    function isUsable(uint256 id) external view returns (bool) {
        return _checkUsable(id);
    }

    function getVault() external view returns (
        uint256 committed,
        uint256 liquid,
        uint256 available,
        uint256 liveRoots,
        uint256 totalRoots
    ) {
        uint256 liquid_ = address(this).balance;
        return (
            vaultCommitted,
            liquid_,
            liquid_ > vaultCommitted ? liquid_ - vaultCommitted : 0,
            liveRootCount,
            rootIds.length
        );
    }

    function getStats() external view returns (
        address owner_,
        uint256 capabilityCount,
        uint256 executionCount,
        uint256 treasuryBalance,
        uint256 vaultCommitted_,
        uint256 vaultLiquid,
        uint256 vaultAvailable,
        uint256 liveRoots,
        uint256 totalRoots
    ) {
        uint256 liquid_ = address(this).balance;
        return (
            owner,
            nextCapabilityId - 1,
            nextExecutionId - 1,
            address(this).balance,
            vaultCommitted,
            liquid_,
            liquid_ > vaultCommitted ? liquid_ - vaultCommitted : 0,
            liveRootCount,
            rootIds.length
        );
    }

    // -----------------------------------------------------------------------
    // Internal helpers
    // -----------------------------------------------------------------------
    function _validateAttenuation(
        Capability storage parent,
        uint256 childMaxTotal,
        uint256 childMaxPerAction,
        string[] calldata childActions,
        string[] calldata childAssets,
        string[] calldata childProhibited,
        address[] calldata childRecipients,
        bool childCanDelegate,
        uint256 childExpiresAt
    ) internal view {
        require(childMaxTotal > 0, "INVALID: max_total > 0");
        require(childMaxPerAction > 0 && childMaxPerAction <= childMaxTotal, "INVALID: max_per_action");

        require(childMaxTotal <= parent.maxTotal, "ATTENUATION: child max_total exceeds parent");
        require(childMaxPerAction <= parent.maxPerAction, "ATTENUATION: child max_per_action exceeds parent");

        require(childActions.length > 0, "ATTENUATION: allowed_actions empty");
        require(childAssets.length > 0, "ATTENUATION: allowed_assets empty");

        // No action both allowed and prohibited
        for (uint256 i = 0; i < childActions.length; i++) {
            for (uint256 j = 0; j < childProhibited.length; j++) {
                require(
                    keccak256(abi.encodePacked(childActions[i])) !=
                        keccak256(abi.encodePacked(childProhibited[j])),
                    "INVALID: action both allowed and prohibited"
                );
            }
        }

        // Child actions ⊆ parent actions
        for (uint256 i = 0; i < childActions.length; i++) {
            bool found = false;
            for (uint256 j = 0; j < parent.allowedActions.length; j++) {
                if (
                    keccak256(abi.encodePacked(childActions[i])) ==
                    keccak256(abi.encodePacked(parent.allowedActions[j]))
                ) {
                    found = true;
                    break;
                }
            }
            require(found, "ATTENUATION: child actions not subset of parent");
        }

        // Child assets ⊆ parent assets
        for (uint256 i = 0; i < childAssets.length; i++) {
            bool found = false;
            for (uint256 j = 0; j < parent.allowedAssets.length; j++) {
                if (
                    keccak256(abi.encodePacked(childAssets[i])) ==
                    keccak256(abi.encodePacked(parent.allowedAssets[j]))
                ) {
                    found = true;
                    break;
                }
            }
            require(found, "ATTENUATION: child assets not subset of parent");
        }

        // Every parent prohibition must remain
        for (uint256 i = 0; i < parent.prohibitedActions.length; i++) {
            bool found = false;
            for (uint256 j = 0; j < childProhibited.length; j++) {
                if (
                    keccak256(abi.encodePacked(parent.prohibitedActions[i])) ==
                    keccak256(abi.encodePacked(childProhibited[j]))
                ) {
                    found = true;
                    break;
                }
            }
            require(found, "ATTENUATION: child removed parent prohibition");
        }

        // Recipients
        if (parent.allowedRecipients.length > 0) {
            if (childRecipients.length == 0) {
                revert PolicyViolation(); // cannot remove restriction
            }
            for (uint256 i = 0; i < childRecipients.length; i++) {
                bool found = false;
                for (uint256 j = 0; j < parent.allowedRecipients.length; j++) {
                    if (childRecipients[i] == parent.allowedRecipients[j]) { found = true; break; }
                }
                require(found, "ATTENUATION: child recipients not subset of parent");
            }
        }

        // Expiry
        if (parent.expiresAt != 0) {
            if (childExpiresAt == 0) revert PolicyViolation(); // cannot remove expiry
            require(childExpiresAt <= parent.expiresAt, "ATTENUATION: child expiry extends beyond parent");
        }

        // Delegation right
        if (!parent.canDelegate) require(!childCanDelegate, "ATTENUATION: child gained delegation rights");
    }

    function _authorizeAction(
        Capability storage cap,
        string memory action,
        string memory asset,
        uint256 amount,
        address recipient
    ) internal view {
        // Check prohibited
        for (uint256 i = 0; i < cap.prohibitedActions.length; i++) {
            if (
                keccak256(abi.encodePacked(cap.prohibitedActions[i])) ==
                keccak256(abi.encodePacked(action))
            ) {
                revert PolicyViolation();
            }
        }
        // Check allowed
        bool actionAllowed = false;
        for (uint256 i = 0; i < cap.allowedActions.length; i++) {
            if (
                keccak256(abi.encodePacked(cap.allowedActions[i])) ==
                keccak256(abi.encodePacked(action))
            ) {
                actionAllowed = true;
                break;
            }
        }
        require(actionAllowed, "POLICY: action not allowed");

        bool assetAllowed = false;
        for (uint256 i = 0; i < cap.allowedAssets.length; i++) {
            if (
                keccak256(abi.encodePacked(cap.allowedAssets[i])) ==
                keccak256(abi.encodePacked(asset))
            ) {
                assetAllowed = true;
                break;
            }
        }
        require(assetAllowed, "POLICY: asset not allowed");

        // Recipients
        if (cap.allowedRecipients.length > 0) {
            bool recipientAllowed = false;
            for (uint256 i = 0; i < cap.allowedRecipients.length; i++) {
                if (cap.allowedRecipients[i] == recipient) { recipientAllowed = true; break; }
            }
            require(recipientAllowed, "POLICY: recipient not allowed");
        }

        require(amount <= cap.maxPerAction, "LIMIT: amount exceeds max_per_action");

        uint256 spentPlus = cap.totalSpent + amount;
        require(spentPlus <= cap.maxTotal, "LIMIT: amount would exceed budget");

        // Double-commitment guard: spent + allocated + amount <= max_total
        uint256 headroom = cap.maxTotal > cap.totalSpent ? cap.maxTotal - cap.totalSpent : 0;
        headroom = headroom > cap.totalAllocated ? headroom - cap.totalAllocated : 0;
        require(amount <= headroom, "BUDGET_RESERVATION: budget reserved for children");
    }

    function _checkUsable(uint256 id) internal view returns (bool) {
        return _checkLineage(id, true);
    }

    /**
     * @dev Walk the lineage of `id` and report whether it is live.
     *
     * @param id                 the capability to test
     * @param requireSelfAccepted when false, the capability itself may still
     *        be un-accepted (that is exactly the state it is in when it is
     *        being accepted) while every ANCESTOR must already be accepted.
     */
    function _checkLineage(uint256 id, bool requireSelfAccepted) internal view returns (bool) {
        Capability storage cap = capabilities[id];
        if (cap.id == 0) return false; // not found
        if (cap.revoked) return false;
        if (cap.expiresAt != 0 && block.timestamp >= cap.expiresAt) return false;

        // Walk lineage
        uint256 cursor = id;
        uint256 hops = 0;
        bool isSelf = true;
        while (cursor != 0) {
            Capability storage cur = capabilities[cursor];
            if (cur.revoked) return false;
            if (cur.expiresAt != 0 && block.timestamp >= cur.expiresAt) return false;
            // A delegated capability that has not been accepted by its child
            // is not part of a live lineage. Roots are accepted at grant time.
            if (!cur.accepted && !(isSelf && !requireSelfAccepted)) return false;
            cursor = cur.parentId;
            isSelf = false;
            hops++;
            if (hops > MAX_DEPTH) return false;
        }
        return true;
    }

    function _sweepExpiredRoots() internal {
        uint256 currentTime = block.timestamp;
        for (uint256 i = 0; i < rootIds.length; i++) {
            uint256 id = rootIds[i];
            if (rootOutstanding[id] == 0) continue;
            Capability storage cap = capabilities[id];
            if (cap.expiresAt != 0 && currentTime >= cap.expiresAt) {
                _releaseRoot(id);
            }
        }
    }

    function _releaseRoot(uint256 rootId) internal {
        uint256 outstanding = rootOutstanding[rootId];
        if (outstanding > 0) {
            rootOutstanding[rootId] = 0;
            vaultCommitted = vaultCommitted > outstanding ? vaultCommitted - outstanding : 0;
            liveRootCount = liveRootCount > 0 ? liveRootCount - 1 : 0;
        }
        if (rootPending[rootId] == 0) {
            delete rootPending[rootId];
        }
    }
}
