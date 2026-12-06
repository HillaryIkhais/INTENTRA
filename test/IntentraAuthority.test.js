const { ethers } = require("hardhat");
const { expect } = require("chai");
const assert = require("assert");

describe("IntentraAuthority", function () {
  let intentra, agentIdMock, owner, agentA, agentB, agentC, agentD, attacker;

  beforeEach(async function () {
    [owner, agentA, agentB, agentC, agentD, attacker] = await ethers.getSigners();

    // The Agent ID registry is the source of truth for identity. In
    // production this is the SPACE ID Agent ID ERC-721 on BNB Chain; in
    // tests it is a local stand-in with the same interface.
    const AgentIdMock = await ethers.getContractFactory("LocalAgentIdMock");
    agentIdMock = await AgentIdMock.deploy();
    await agentIdMock.waitForDeployment();

    // A, B, C and D hold an Agent ID. `attacker` deliberately does NOT, so the
    // identity gate can be tested against a real address.
    for (const agent of [agentA, agentB, agentC, agentD]) {
      await (await agentIdMock.mint(agent.address)).wait();
    }

    const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
    intentra = await IntentraAuthority.deploy(await agentIdMock.getAddress());
    await intentra.waitForDeployment();

    // Fund the vault so grantRoot's vault check passes in tests
    await intentra.deposit({ value: ethers.parseEther("100") });
  });

  // ---------------------------------------------------------------------------
  // Helpers
  // ---------------------------------------------------------------------------

  /** Grant a root to `agent` and return its capability id. */
  async function grantRootTo(agent, maxTotal = 1000, maxPerAction = 400) {
    const tx = await intentra.grantRoot(
      agent.address, maxTotal, maxPerAction,
      ["transfer"], ["NATIVE"], [],
      [], true, 0
    );
    const receipt = await tx.wait();
    const grantEvent = receipt.logs.find((log) => {
      try {
        const parsed = intentra.interface.parseLog(log);
        return parsed && parsed.name === "Grant";
      } catch (e) { return false; }
    });
    return intentra.interface.parseLog(grantEvent).args.capabilityId;
  }

  /** Delegate from `parent` to `child` and return the new capability id. */
  async function delegateTo(parentId, child, maxTotal = 400, maxPerAction = 400, signer = null) {
    const from = signer || intentra;
    const tx = await from.delegate(
      parentId, child.address, maxTotal, maxPerAction,
      ["transfer"], ["NATIVE"], [],
      [], true, 0
    );
    const receipt = await tx.wait();
    const delegateEvent = receipt.logs.find((log) => {
      try {
        const parsed = intentra.interface.parseLog(log);
        return parsed && parsed.name === "Delegate";
      } catch (e) { return false; }
    });
    return intentra.interface.parseLog(delegateEvent).args.capabilityId;
  }

  /** The child accepts the delegation proposed to it. */
  async function accept(childId, child) {
    await (await intentra.connect(child).acceptDelegation(childId)).wait();
  }

  describe("grantRoot", function () {
    it("only owner can grant root", async function () {
      await expect(
        intentra.connect(agentA).grantRoot(
          agentA.address, 1000, 400,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.reverted; // custom error UnauthorizedSigner
    });

    it("creates root capability with correct values", async function () {
      const tx = await intentra.grantRoot(
        agentA.address, 1000, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const receipt = await tx.wait();
      const grantEvent = receipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
        return parsed && parsed.name === "Grant";
        } catch (e) { return false; }
      });
      const parsed = intentra.interface.parseLog(grantEvent);
      const id = parsed.args.capabilityId;

      const cap = await intentra.getCapability(id);
      assert.equal(cap[3], agentA.address); // agent
      assert.equal(cap[5], 1000); // maxTotal
      assert.equal(cap[6], 400); // maxPerAction
      assert.equal(cap[11], false); // revoked
      assert.equal(cap[12], true); // accepted — a root is granted, not proposed
    });

    it("rejects zero maxTotal", async function () {
      await expect(
        intentra.grantRoot(
          agentA.address, 0, 100,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("INVALID: max_total must be > 0");
    });

    it("rejects granting to an address with no Agent ID", async function () {
      await expect(
        intentra.grantRoot(
          attacker.address, 1000, 400,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("AGENT_ID: agent does not hold an Agent ID");
    });
  });

  // ---------------------------------------------------------------------------
  // Agent ID identity gate
  // ---------------------------------------------------------------------------

  describe("Agent ID identity gate", function () {
    it("reports holder status from the ERC-721 registry", async function () {
      expect(await intentra.isAgentIDHolder(agentA.address)).to.equal(true);
      expect(await intentra.isAgentIDHolder(attacker.address)).to.equal(false);
      expect(await intentra.verifyAgentID(agentA.address)).to.equal(true);
    });

    it("rejects delegating to an address with no Agent ID", async function () {
      const rootId = await grantRootTo(agentA);
      await expect(
        intentra.connect(agentA).delegate(
          rootId, attacker.address, 100, 50,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("AGENT_ID: child agent does not hold an Agent ID");
    });

    it("rejects execution by an address that lost its Agent ID", async function () {
      const rootId = await grantRootTo(agentA);
      // Agent A's Agent ID is burned, so A is no longer an eligible agent.
      await (await agentIdMock.burn(agentA.address)).wait();

      await expect(
        intentra.connect(agentA).executeTransfer(
          rootId, 10, agentC.address, "req-no-id"
        )
      ).to.be.revertedWith("AGENT_ID: agent does not hold an Agent ID");
    });
  });

  describe("delegate", function () {
    let rootId;

    beforeEach(async function () {
      rootId = await grantRootTo(agentA);
    });

    it("only parent agent can delegate", async function () {
      await expect(
        intentra.connect(attacker).delegate(
          rootId, agentB.address, 100, 50,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.reverted; // custom error UnauthorizedSigner
    });

    it("child cannot exceed parent max_total (attenuation)", async function () {
      await expect(
        intentra.connect(agentA).delegate(
          rootId, agentB.address, 1001, 50,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("ATTENUATION: child max_total exceeds parent");
    });

    it("child cannot exceed parent max_per_action", async function () {
      await expect(
        intentra.connect(agentA).delegate(
          rootId, agentB.address, 500, 401,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("ATTENUATION: child max_per_action exceeds parent");
    });

    it("aggregate reservation blocks double commitment", async function () {
      // A reserves 400 for B
      await delegateTo(rootId, agentB, 400, 100, intentra.connect(agentA));
      // A reserves 400 for C
      await delegateTo(rootId, agentC, 400, 100, intentra.connect(agentA));
      // A tries to reserve 201 for D — 400+400+201 = 1001 > 1000
      await expect(
        intentra.connect(agentA).delegate(
          rootId, agentD.address, 201, 100,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: would exceed parent max_total");
    });

    it("valid delegation succeeds", async function () {
      const tx = await intentra.connect(agentA).delegate(
        rootId, agentB.address, 400, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const receipt = await tx.wait();
      const delegateEvent = receipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Delegate";
        } catch (e) { return false; }
      });
      const dParsed = intentra.interface.parseLog(delegateEvent);
      const id = dParsed.args.capabilityId;

      const cap = await intentra.getCapability(id);
      assert.equal(cap[3], agentB.address); // child agent
      assert.equal(cap[5], 400); // maxTotal
      assert.equal(cap[10], false); // revoked
      assert.equal(cap[12], false); // NOT accepted — it is a proposal
    });
  });

  // ---------------------------------------------------------------------------
  // acceptDelegation
  // ---------------------------------------------------------------------------

  describe("acceptDelegation", function () {
    let rootId, childId;

    beforeEach(async function () {
      rootId = await grantRootTo(agentA);
      childId = await delegateTo(rootId, agentB, 400, 400, intentra.connect(agentA));
    });

    it("a proposed delegation cannot spend until it is accepted", async function () {
      await expect(
        intentra.connect(agentB).executeTransfer(
          childId, 10, agentC.address, "req-unaccepted"
        )
      ).to.be.revertedWith("REVOKED_LINEAGE: capability is not usable");
    });

    it("a proposed delegation cannot delegate until it is accepted", async function () {
      await expect(
        intentra.connect(agentB).delegate(
          childId, agentC.address, 100, 50,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("REVOKED_LINEAGE: parent capability is not usable");
    });

    it("only the named child may accept", async function () {
      await expect(
        intentra.connect(agentC).acceptDelegation(childId)
      ).to.be.revertedWith("UNAUTHORIZED: only the named child may accept");
    });

    it("cannot accept twice", async function () {
      await accept(childId, agentB);
      await expect(
        intentra.connect(agentB).acceptDelegation(childId)
      ).to.be.revertedWith("ALREADY_ACCEPTED: delegation already accepted");
    });

    it("acceptance makes the capability usable", async function () {
      await accept(childId, agentB);
      const cap = await intentra.getCapability(childId);
      assert.equal(cap[12], true); // accepted
      assert.ok(cap[13] > 0); // acceptedAt

      expect(await intentra.isUsable(childId)).to.equal(true);

      await intentra.connect(agentB).executeTransfer(
        childId, 10, agentC.address, "req-accepted"
      );
    });

    it("getLineage returns exactly the ancestors, with no padding", async function () {
      // B must accept before it can delegate onward — so accept first,
      // then build A -> B -> C.
      await accept(childId, agentB);
      const cId = await delegateTo(childId, agentC, 100, 50, intentra.connect(agentB));

      const lineageC = await intentra.getLineage(cId);
      assert.equal(lineageC.length, 3, "lineage must contain only real ancestors");
      assert.equal(lineageC[0], cId);
      assert.equal(lineageC[1], childId);
      assert.equal(lineageC[2], rootId);

      const lineageB = await intentra.getLineage(childId);
      assert.equal(lineageB.length, 2);
      assert.equal(lineageB[0], childId);
      assert.equal(lineageB[1], rootId);

      const lineageRoot = await intentra.getLineage(rootId);
      assert.equal(lineageRoot.length, 1);
      assert.equal(lineageRoot[0], rootId);

      // No element may be zero — a zero would mean a padding slot leaked out.
      for (const id of lineageC) assert.ok(id > 0, "lineage must not contain padding zeros");
    });

    it("a root cannot be accepted (it is granted, not proposed)", async function () {
      await expect(
        intentra.connect(agentA).acceptDelegation(rootId)
      ).to.be.revertedWith("INVALID: root capabilities are granted, not accepted");
    });

    it("cannot accept a delegation whose parent has been revoked", async function () {
      await intentra.connect(owner).revoke(rootId, "owner stop");
      await expect(
        intentra.connect(agentB).acceptDelegation(childId)
      ).to.be.revertedWith("REVOKED_LINEAGE: delegation is no longer live");
    });
  });

  describe("executeTransfer", function () {
    let rootId, childId;

    beforeEach(async function () {
      rootId = await grantRootTo(agentA);
      childId = await delegateTo(rootId, agentB, 400, 400, intentra.connect(agentA));
      await accept(childId, agentB);
    });

    it("only capability agent can execute", async function () {
      await expect(
        intentra.connect(attacker).executeTransfer(
          childId, 100, agentC.address, "req-1"
        )
      ).to.be.reverted; // custom error UnauthorizedSigner
    });

    it("replay attack is rejected", async function () {
      await intentra.connect(agentB).executeTransfer(
        childId, 100, agentC.address, "req-1"
      );
      await expect(
        intentra.connect(agentB).executeTransfer(
          childId, 100, agentC.address, "req-1"
        )
      ).to.be.revertedWith("REPLAY: request_id already used");
    });

    it("amount exceeding per-action limit is rejected", async function () {
      await expect(
        intentra.connect(agentB).executeTransfer(
          childId, 401, agentC.address, "req-2"
        )
      ).to.be.revertedWith("LIMIT: amount exceeds max_per_action");
    });

    it("double-commitment guard blocks spend reserved for children", async function () {
      // B has maxPerAction=400, maxTotal=400. Spend 100 first, then try 301 more.
      // headroom = 400 - 100 - 0 = 300. Spending 301 exceeds headroom.
      await intentra.connect(agentB).executeTransfer(
        childId, 100, agentC.address, "req-first"
      );
      await expect(
        intentra.connect(agentB).executeTransfer(
          childId, 301, agentC.address, "req-second"
        )
      ).to.be.revertedWith("LIMIT: amount would exceed budget");
    });

    it("valid transfer succeeds", async function () {
      const tx = await intentra.connect(agentB).executeTransfer(
        childId, 100, agentC.address, "req-valid"
      );
      const receipt = await tx.wait();

      // Find the Execute event
      const execEvent = receipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Execute";
        } catch (e) { return false; }
      });
      const parsed = intentra.interface.parseLog(execEvent);
      assert.equal(parsed.args.recipient, agentC.address);
      assert.equal(parsed.args.amount, 100);
      assert.equal(parsed.args.requestId, "req-valid");
    });
  });

  describe("revoke", function () {
    let rootId, childId;

    beforeEach(async function () {
      rootId = await grantRootTo(agentA);
      childId = await delegateTo(rootId, agentB, 400, 400, intentra.connect(agentA));
      await accept(childId, agentB);
    });

    it("only owner, agent, or ancestor can revoke", async function () {
      await expect(
        intentra.connect(attacker).revoke(childId, "attack")
      ).to.be.reverted; // custom error UnauthorizedDelegate
    });

    it("revoking root invalidates descendants transitively", async function () {
      await intentra.connect(owner).revoke(rootId, "owner stop");

      // B cannot execute after root revoked
      await expect(
        intentra.connect(agentB).executeTransfer(
          childId, 100, agentC.address, "req-after-revoke"
        )
      ).to.be.reverted; // lineage walk finds revoked root
    });

    it("cannot revoke twice", async function () {
      await intentra.connect(owner).revoke(rootId, "first");
      await expect(
        intentra.connect(owner).revoke(rootId, "second")
      ).to.be.revertedWith("INVALID: already revoked");
    });

    it("child revocation releases unused allocation back to parent", async function () {
      // Parent A has maxTotal=1000, delegated 400 to B (accepted)
      // A's totalAllocated = 400
      const capBefore = await intentra.getCapability(rootId);
      assert.equal(capBefore[8], 400, "parent totalAllocated should be 400 before child revocation");

      // Revoke the child — B had maxTotal=400, totalSpent=0, so unspent=400
      await intentra.connect(owner).revoke(childId, "child done");

      // Parent's totalAllocated should decrease by B's unspent amount (400)
      const capAfter = await intentra.getCapability(rootId);
      assert.equal(capAfter[8], 0, "parent totalAllocated should be 0 after child revocation");
    });

    it("nested revocation: revoking B releases B's unused allocation and invalidates C", async function () {
      // Set up: Root A=1000 → B=600 → C=400
      // Need a fresh root and two levels of delegation
      const nestedRootId = await grantRootTo(agentA, 1000, 400);

      // A delegates 600 to B
      const bId = await delegateTo(nestedRootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      // B delegates 400 to C
      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      // C spends 200 of its 400
      await intentra.connect(agentC).executeTransfer(
        cId, 200, agentC.address, "c-spend-200"
      );

      // Verify state before revocation
      const capBBefore = await intentra.getCapability(bId);
      const capCBefore = await intentra.getCapability(cId);
      const subtreeBBefore = await intentra.getSubtreeSpent(bId);
      const subtreeABefore = await intentra.getSubtreeSpent(nestedRootId);
      assert.equal(capBBefore[8], 400, "B totalAllocated should be 400 before revocation");
      assert.equal(capCBefore[7], 200, "C totalSpent should be 200");
      assert.equal(subtreeBBefore, 200, "B subtreeSpent should be 200 (C's spending)");
      assert.equal(subtreeABefore, 200, "A subtreeSpent should be 200 (C's spending propagated up)");

      // Revoke B — C is transitively revoked. B's unspent = maxTotal - subtreeSpent = 600 - 200 = 400.
      // That 400 goes back to A. A retains 200 (the amount C already consumed).
      await intentra.connect(owner).revoke(bId, "revoke intermediate B");

      // B and C are now revoked
      const capBAfter = await intentra.getCapability(bId);
      const capCAfter = await intentra.getCapability(cId);
      assert.equal(capBAfter[11], true, "B should be revoked");
      assert.equal(capCAfter[11], true, "C should be transitively revoked");

      // C cannot execute after revocation
      await expect(
        intentra.connect(agentC).executeTransfer(
          cId, 50, agentC.address, "c-after-revoke"
        )
      ).to.be.reverted;

      // A's totalAllocated should decrease by B's genuinely unspent amount (400),
      // but retain 200 representing what C already spent.
      const capAAfter = await intentra.getCapability(nestedRootId);
      assert.equal(capAAfter[8], 200, "A totalAllocated should be 200 after B revocation (C spent 200)");
    });

    it("cannot over-delegate after descendant spending consumed allocation", async function () {
      // A=1000 → B=600 → C=400. C spends 200.
      // A's subtreeSpent = 200. A's totalAllocated = 600 (to B).
      // A's allocatable headroom = 1000 - 0 - 600 = 400. But 200 of that 400
      // is already consumed by C via B. So A can only delegate 200 more.
      const nestedRootId = await grantRootTo(agentA, 1000, 400);

      const bId = await delegateTo(nestedRootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      await intentra.connect(agentC).executeTransfer(
        cId, 200, agentC.address, "c-spend-200"
      );

      // A's totalAllocated is 600 (to B). A's headroom = 1000 - 0 - 600 = 400.
      // But C spent 200 through B, so only 200 of that 400 is genuinely free.
      // Trying to delegate 801 should fail.
      await expect(
        intentra.connect(agentA).delegate(
          nestedRootId, agentD.address, 801, 100,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: would exceed parent max_total");

      // Delegating exactly 200 should succeed (200 = 400 headroom - 200 consumed).
      await intentra.connect(agentA).delegate(
        nestedRootId, agentD.address, 200, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
    });

    it("revoking C directly releases only C's unused allocation to B", async function () {
      // A=1000 → B=600 → C=400. C spends 200.
      const nestedRootId = await grantRootTo(agentA, 1000, 400);

      const bId = await delegateTo(nestedRootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      await intentra.connect(agentC).executeTransfer(
        cId, 200, agentC.address, "c-spend-200"
      );

      // C's subtreeSpent = 200. C's unspent = 400 - 200 = 200.
      // Revoking C releases 200 back to B's totalAllocated.
      const capBBefore = await intentra.getCapability(bId);
      assert.equal(capBBefore[8], 400, "B totalAllocated should be 400 before C revocation");

      await intentra.connect(owner).revoke(cId, "revoke C directly");

      const capBAfter = await intentra.getCapability(bId);
      // B's totalAllocated was 400 (to C). C's unused 200 returns to B.
      assert.equal(capBAfter[8], 200, "B totalAllocated should be 200 after C revocation");

      // C cannot execute after revocation
      await expect(
        intentra.connect(agentC).executeTransfer(
          cId, 50, agentC.address, "c-after-revoke"
        )
      ).to.be.reverted;
    });

    it("B can re-delegate genuinely available authority after downstream spending", async function () {
      // A=1000 → B=600 → C=400. C spends 200.
      const nestedRootId = await grantRootTo(agentA, 1000, 400);

      const bId = await delegateTo(nestedRootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      await intentra.connect(agentC).executeTransfer(
        cId, 200, agentC.address, "c-spend-200"
      );

      // B's maxTotal=600, totalSpent=0, totalAllocated=400 (to C).
      // B's own headroom = 600 - 0 - 400 = 200.
      // C spent 200 from C's own allocation, not B's own unspent.
      // So B can delegate 200 more.
      await intentra.connect(agentB).delegate(
        bId, agentD.address, 200, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );

      // And should NOT be able to delegate 201 more
      await expect(
        intentra.connect(agentB).delegate(
          bId, agentD.address, 201, 100,
          ["transfer"], ["NATIVE"], [],
          [], true, 0
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: would exceed parent max_total");
    });

    it("root revocation still invalidates all descendants with subtree spending", async function () {
      // A=1000 → B=600 → C=400. C spends 200.
      const nestedRootId = await grantRootTo(agentA, 1000, 400);

      const bId = await delegateTo(nestedRootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      await intentra.connect(agentC).executeTransfer(
        cId, 200, agentC.address, "c-spend-200"
      );

      // Revoke root — everything dies
      await intentra.connect(owner).revoke(nestedRootId, "revoke root");

      // All capabilities are revoked
      assert.equal((await intentra.getCapability(nestedRootId))[11], true, "A revoked");
      assert.equal((await intentra.getCapability(bId))[11], true, "B revoked");
      assert.equal((await intentra.getCapability(cId))[11], true, "C revoked");

      // None can execute
      await expect(
        intentra.connect(agentA).executeTransfer(nestedRootId, 10, agentC.address, "a-after-root-revoke")
      ).to.be.reverted;
      await expect(
        intentra.connect(agentB).executeTransfer(bId, 10, agentC.address, "b-after-root-revoke")
      ).to.be.reverted;
      await expect(
        intentra.connect(agentC).executeTransfer(cId, 10, agentC.address, "c-after-root-revoke")
      ).to.be.reverted;
    });

    it("deeper delegation tree produces correct aggregate spending", async function () {
      // A=1000 → B=500 → C=300 → D=200. D spends 100.
      const rootId = await grantRootTo(agentA, 1000, 400);
      const bId = await delegateTo(rootId, agentB, 500, 400, intentra.connect(agentA));
      await accept(bId, agentB);
      const cId = await delegateTo(bId, agentC, 300, 300, intentra.connect(agentB));
      await accept(cId, agentC);
      const dId = await delegateTo(cId, agentD, 200, 200, intentra.connect(agentC));
      await accept(dId, agentD);

      await intentra.connect(agentD).executeTransfer(
        dId, 100, agentD.address, "d-spend-100"
      );

      // subtreeSpent should be 100 at every level
      assert.equal(await intentra.getSubtreeSpent(dId), 100, "D subtreeSpent = 100");
      assert.equal(await intentra.getSubtreeSpent(cId), 100, "C subtreeSpent = 100");
      assert.equal(await intentra.getSubtreeSpent(bId), 100, "B subtreeSpent = 100");
      assert.equal(await intentra.getSubtreeSpent(rootId), 100, "A subtreeSpent = 100");

      // Revoke C — C's unspent = 300 - 100 = 200 goes back to B
      const capBBefore = await intentra.getCapability(bId);
      assert.equal(capBBefore[8], 300, "B totalAllocated = 300 before C revocation");

      await intentra.connect(owner).revoke(cId, "revoke C");

      const capBAfter = await intentra.getCapability(bId);
      // B's totalAllocated was 300 (to C). C's unused 200 returns to B.
      assert.equal(capBAfter[8], 100, "B totalAllocated = 100 after C revocation");
    });
  });

  describe("vault accounting", function () {
    it("reports committed == root outstanding sum", async function () {
      await grantRootTo(agentA, 1000, 400);

      const vault = await intentra.getVault();
      assert.equal(vault[0], 1000); // committed
      assert.equal(vault[4], 1); // liveRoots
    });

    it("releases root on revoke", async function () {
      const id = await grantRootTo(agentA, 1000, 400);

      await intentra.connect(owner).revoke(id, "test");

      const vault = await intentra.getVault();
      assert.equal(vault[0], 0); // committed released
      assert.equal(vault[3], 0); // liveRoots
    });
  });

  // ---------------------------------------------------------------------------
  // Agent Team Vault — recursive budget proof
  // ---------------------------------------------------------------------------

  describe("Agent Team Vault (double-commitment proof)", function () {
    it("demonstrates double-commitment rejection across delegation tree", async function () {
      // Owner grants root with $100 (1000 units), maxPerAction=1000 to allow testing budget guard
      const rootId = await grantRootTo(agentA, 1000, 1000);

      // Agent A delegates $60 to Agent B
      const bId = await delegateTo(rootId, agentB, 600, 400, intentra.connect(agentA));
      await accept(bId, agentB);

      // Agent B delegates $40 to Agent C
      const cId = await delegateTo(bId, agentC, 400, 400, intentra.connect(agentB));
      await accept(cId, agentC);

      // Verify the delegation tree: A=1000, B=600, C=400
      const capA = await intentra.getCapability(rootId);
      const capB = await intentra.getCapability(bId);
      const capC = await intentra.getCapability(cId);
      assert.equal(capA[5], 1000); // A maxTotal
      assert.equal(capB[5], 600); // B maxTotal
      assert.equal(capC[5], 400); // C maxTotal

      // A tries to spend $401 while $600 is reserved for B
      // headroom = 1000 - 0 - 600 = 400. 401 > 400, so BUDGET_RESERVATION fires
      await expect(
        intentra.connect(agentA).executeTransfer(
          rootId, 401, agentC.address, "root-spend-401"
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: budget reserved for children");

      // Valid: A spends 400 (within headroom of 400)
      await intentra.connect(agentA).executeTransfer(
        rootId, 400, agentC.address, "root-spend-400"
      );

      // B tries to spend $50 while $400 is reserved for C
      // B headroom = 600 - 0 - 400 = 200. 201 > 200, so BUDGET_RESERVATION fires
      await expect(
        intentra.connect(agentB).executeTransfer(
          bId, 201, agentC.address, "b-spend-201"
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: budget reserved for children");

      // Valid: B spends 200
      await intentra.connect(agentB).executeTransfer(
        bId, 200, agentC.address, "b-spend-200"
      );

      // C spends 400 (its full allocation)
      await intentra.connect(agentC).executeTransfer(
        cId, 400, agentC.address, "c-spend-400"
      );

      // Verify vault accounting — committed decreases as budget is consumed
      // A spent 400 + B spent 200 + C spent 400 = 1000 total consumed
      const vault = await intentra.getVault();
      assert.equal(vault[0], 0); // committed = 1000 - 1000 spent
      assert.equal(vault[3], 1); // liveRoots = 1

      // Revoke root — descendants become unusable
      await intentra.connect(owner).revoke(rootId, "team dissolved");

      // B cannot execute after revocation
      await expect(
        intentra.connect(agentB).executeTransfer(
          bId, 50, agentC.address, "b-after-revoke"
        )
      ).to.be.reverted;

      // C cannot execute after revocation
      await expect(
        intentra.connect(agentC).executeTransfer(
          cId, 50, agentC.address, "c-after-revoke"
        )
      ).to.be.reverted;
    });

    it("verifies aggregate budget conservation at every node", async function () {
      const rootId = await grantRootTo(agentA, 1000, 400);

      // Delegate $300 to B, $300 to C (600 total allocated)
      await delegateTo(rootId, agentB, 300, 100, intentra.connect(agentA));
      await delegateTo(rootId, agentC, 300, 100, intentra.connect(agentA));

      // A's headroom = 1000 - 0 - 600 = 400
      // A can spend up to 400
      await intentra.connect(agentA).executeTransfer(
        rootId, 400, agentC.address, "a-spend-400"
      );

      // A cannot spend more (headroom exhausted)
      await expect(
        intentra.connect(agentA).executeTransfer(
          rootId, 1, agentC.address, "a-spend-1-more"
        )
      ).to.be.revertedWith("BUDGET_RESERVATION: budget reserved for children");

      // Verify vault — committed decreases as budget is consumed (400 spent)
      const vault = await intentra.getVault();
      assert.equal(vault[0], 600); // committed = 1000 - 400 spent
    });
  });
});
