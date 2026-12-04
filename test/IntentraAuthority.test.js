const { ethers } = require("hardhat");
const { expect } = require("chai");
const assert = require("assert");

describe("IntentraAuthority", function () {
  let intentra, owner, agentA, agentB, agentC, attacker;

  beforeEach(async function () {
    [owner, agentA, agentB, agentC, attacker] = await ethers.getSigners();

    const IntentraAuthority = await ethers.getContractFactory("IntentraAuthority");
    intentra = await IntentraAuthority.deploy(owner.address);
    await intentra.waitForDeployment();

    // Fund the vault so grantRoot's vault check passes in tests
    await intentra.deposit({ value: ethers.parseEther("100") });
  });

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
  });

  describe("delegate", function () {
    let rootId;

    beforeEach(async function () {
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
      rootId = parsed.args.capabilityId;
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
      await intentra.connect(agentA).delegate(
        rootId, agentB.address, 400, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      // A reserves 400 for C
      await intentra.connect(agentA).delegate(
        rootId, agentC.address, 400, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      // A tries to reserve 201 for D — 400+400+201 = 1001 > 1000
      await expect(
        intentra.connect(agentA).delegate(
          rootId, attacker.address, 201, 100,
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
    });
  });

  describe("executeTransfer", function () {
    let rootId, childId;

    beforeEach(async function () {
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
      rootId = parsed.args.capabilityId;

      const tx2 = await intentra.connect(agentA).delegate(
        rootId, agentB.address, 400, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const receipt2 = await tx2.wait();
      const delegateEvent = receipt2.logs.find((log) => {
        try {
          const parsed2 = intentra.interface.parseLog(log);
          return parsed2 && parsed2.name === "Delegate";
        } catch (e) { return false; }
      });
      const dParsed = intentra.interface.parseLog(delegateEvent);
      childId = dParsed.args.capabilityId;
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
      rootId = parsed.args.capabilityId;

      const tx2 = await intentra.connect(agentA).delegate(
        rootId, agentB.address, 400, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const receipt2 = await tx2.wait();
      const delegateEvent = receipt2.logs.find((log) => {
        try {
          const parsed2 = intentra.interface.parseLog(log);
          return parsed2 && parsed2.name === "Delegate";
        } catch (e) { return false; }
      });
      const dParsed = intentra.interface.parseLog(delegateEvent);
      childId = dParsed.args.capabilityId;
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
  });

  describe("vault accounting", function () {
    it("reports committed == root outstanding sum", async function () {
      await intentra.grantRoot(
        agentA.address, 1000, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );

      const vault = await intentra.getVault();
      assert.equal(vault[0], 1000); // committed
      assert.equal(vault[4], 1); // liveRoots
    });

    it("releases root on revoke", async function () {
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
      const rootTx = await intentra.grantRoot(
        agentA.address, 1000, 1000,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const rootReceipt = await rootTx.wait();
      const rootEvent = rootReceipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Grant";
        } catch (e) { return false; }
      });
      const rootParsed = intentra.interface.parseLog(rootEvent);
      const rootId = rootParsed.args.capabilityId;

      // Agent A delegates $60 to Agent B
      const bTx = await intentra.connect(agentA).delegate(
        rootId, agentB.address, 600, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const bReceipt = await bTx.wait();
      const bEvent = bReceipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Delegate";
        } catch (e) { return false; }
      });
      const bParsed = intentra.interface.parseLog(bEvent);
      const bId = bParsed.args.capabilityId;

      // Agent B delegates $40 to Agent C
      const cTx = await intentra.connect(agentB).delegate(
        bId, agentC.address, 400, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const cReceipt = await cTx.wait();
      const cEvent = cReceipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Delegate";
        } catch (e) { return false; }
      });
      const cParsed = intentra.interface.parseLog(cEvent);
      const cId = cParsed.args.capabilityId;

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
      const rootTx = await intentra.grantRoot(
        agentA.address, 1000, 400,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      const rootReceipt = await rootTx.wait();
      const rootEvent = rootReceipt.logs.find((log) => {
        try {
          const parsed = intentra.interface.parseLog(log);
          return parsed && parsed.name === "Grant";
        } catch (e) { return false; }
      });
      const rootParsed = intentra.interface.parseLog(rootEvent);
      const rootId = rootParsed.args.capabilityId;

      // Delegate $300 to B, $300 to C (600 total allocated)
      await intentra.connect(agentA).delegate(
        rootId, agentB.address, 300, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );
      await intentra.connect(agentA).delegate(
        rootId, agentC.address, 300, 100,
        ["transfer"], ["NATIVE"], [],
        [], true, 0
      );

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
