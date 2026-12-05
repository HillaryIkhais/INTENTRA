// SPDX-License-Identifier: MIT
pragma solidity ^0.8.20;

/**
 * @title LocalAgentIdMock
 * @dev A minimal ERC-721 used ONLY on the local Hardhat chain to exercise
 * INTENTRA's Agent ID gate.
 *
 * IMPORTANT — READ THIS BEFORE REUSING THE CODE:
 * This is NOT the official Binance Agent ID contract. It is a local stand-in
 * so the authorization path can be driven end to end without mainnet
 * credentials. On BNB Chain testnet/mainnet, `IntentraAuthority` must be
 * constructed with the OFFICIAL Agent ID ERC-721 address
 * (deploy with `AGENT_ID_NFT=<official address>`).
 *
 * It implements exactly the two functions `IntentraAuthority` reads:
 *   - balanceOf(address) — does this address hold an Agent ID?
 *   - ownerOf(uint256)   — who owns this token?
 */
contract LocalAgentIdMock {
    string public name = "Local Agent ID (dev stand-in)";
    string public symbol = "LAID";

    mapping(uint256 => address) private _owners;
    mapping(address => uint256) private _balances;
    uint256 private _nextTokenId = 1;

    event Transfer(address indexed from, address indexed to, uint256 indexed tokenId);

    /// @notice Mint a local Agent ID to an address.
    function mint(address to) external returns (uint256 tokenId) {
        require(to != address(0), "ERC721: mint to the zero address");
        tokenId = _nextTokenId++;
        _owners[tokenId] = to;
        _balances[to] += 1;
        emit Transfer(address(0), to, tokenId);
    }

    /// @notice Burn a local Agent ID — used to test that INTENTRA re-checks
    /// identity at execution, not only at grant time.
    function burn(address from) external returns (uint256 tokenId) {
        require(from != address(0), "ERC721: burn from the zero address");
        require(_balances[from] > 0, "ERC721: burn balance exceeds balance");
        for (uint256 i = 1; i < _nextTokenId; i++) {
            if (_owners[i] == from) {
                tokenId = i;
                break;
            }
        }
        require(tokenId != 0, "ERC721: no token to burn");
        delete _owners[tokenId];
        _balances[from] -= 1;
        emit Transfer(from, address(0), tokenId);
    }

    /// @notice How many Agent IDs an address holds.
    function balanceOf(address owner) external view returns (uint256) {
        if (owner == address(0)) revert("ERC721: balance query for the zero address");
        return _balances[owner];
    }

    /// @notice The owner of a given Agent ID token.
    function ownerOf(uint256 tokenId) external view returns (address) {
        address owner = _owners[tokenId];
        if (owner == address(0)) revert("ERC721: invalid token ID");
        return owner;
    }

    /// @notice Does this address hold at least one Agent ID?
    function hasAgentId(address owner) external view returns (bool) {
        return _balances[owner] > 0;
    }
}
