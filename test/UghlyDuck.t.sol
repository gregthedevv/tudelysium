// SPDX-License-Identifier: MIT
pragma solidity 0.8.24;

import {Test} from "forge-std/Test.sol";
import {UghlyDuck} from "../public/contracts/UghlyDuck.sol";
import {Ownable} from "@openzeppelin/contracts/access/Ownable.sol";

contract NoReceiver {}

contract UghlyDuckTest is Test {
    UghlyDuck duck;
    address alice = makeAddr("alice");
    address bob = makeAddr("bob");
    address carol = makeAddr("carol");
    uint256 constant WL = 0.1 ether;
    uint256 constant PUB = 0.25 ether;

    function setUp() public {
        duck = new UghlyDuck(
            "The Ugly Duck",
            "TUD",
            111,
            [uint256(0), WL, PUB],
            [uint256(1), 2, 2],
            [uint256(10), 50, 0],
            "https://example.com/hidden.json"
        );
        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
        vm.deal(carol, 100 ether);
    }

    function _list(uint8 p, address a) internal {
        address[] memory l = new address[](1);
        l[0] = a;
        duck.setAllowlist(p, l, true);
    }

    function test_Config() public view {
        assertEq(duck.name(), "The Ugly Duck");
        assertEq(duck.symbol(), "TUD");
        assertEq(duck.MAX_SUPPLY(), 111);
        assertEq(duck.phase(), 0);
        (uint256 p1, uint256 m1, uint256 c1, bool a1) = duck.phaseConfig(1);
        (uint256 p2, uint256 m2, uint256 c2, bool a2) = duck.phaseConfig(2);
        (uint256 p3, uint256 m3, uint256 c3, bool a3) = duck.phaseConfig(3);
        assertEq(p1, 0); assertEq(m1, 1); assertEq(c1, 10); assertTrue(a1);
        assertEq(p2, WL); assertEq(m2, 2); assertEq(c2, 50); assertTrue(a2);
        assertEq(p3, PUB); assertEq(m3, 2); assertEq(c3, 0); assertFalse(a3);
    }

    function test_ClosedReverts() public {
        vm.prank(alice);
        vm.expectRevert(UghlyDuck.MintClosed.selector);
        duck.mint(1);
    }

    function test_FreeMintAllowlistOnlyOnePerWallet() public {
        duck.setPhase(1);
        vm.prank(alice);
        vm.expectRevert(UghlyDuck.NotAllowlisted.selector);
        duck.mint(1);

        _list(1, alice);
        vm.prank(alice);
        duck.mint(1);
        assertEq(duck.ownerOf(1), alice); // the mint starts at #1; the owner reserve is #112–121

        vm.prank(alice);
        vm.expectRevert(UghlyDuck.WalletLimit.selector);
        duck.mint(1);

        vm.prank(bob);
        vm.expectRevert(UghlyDuck.NotAllowlisted.selector);
        duck.mint(1);
    }

    function test_FreeMintCapIsTen() public {
        duck.setPhase(1);
        for (uint256 i = 0; i < 10; ++i) {
            address a = address(uint160(0x1000 + i));
            _list(1, a);
            vm.prank(a);
            duck.mint(1);
        }
        address late = address(uint160(0x2000));
        _list(1, late);
        vm.prank(late);
        vm.expectRevert(UghlyDuck.PhaseSoldOut.selector);
        duck.mint(1);
        assertEq(duck.phaseMinted(1), 10);
    }

    function test_FreeMintRejectsPayment() public {
        duck.setPhase(1);
        _list(1, alice);
        vm.prank(alice);
        vm.expectRevert(UghlyDuck.WrongPayment.selector);
        duck.mint{value: 1 wei}(1);
    }

    function test_WhitelistPriceAndLimit() public {
        _list(2, bob);
        duck.setPhase(2);
        vm.startPrank(bob);
        vm.expectRevert(UghlyDuck.WrongPayment.selector);
        duck.mint{value: WL}(2);
        duck.mint{value: 2 * WL}(2);
        vm.expectRevert(UghlyDuck.WalletLimit.selector);
        duck.mint{value: WL}(1);
        vm.stopPrank();
        assertEq(duck.balanceOf(bob), 2);
        assertEq(address(duck).balance, 2 * WL);

        vm.prank(carol);
        vm.expectRevert(UghlyDuck.NotAllowlisted.selector);
        duck.mint{value: WL}(1);
    }

    function test_WhitelistCapIsFifty() public {
        duck.setPhase(2);
        for (uint256 i = 0; i < 25; ++i) {
            address a = address(uint160(0x3000 + i));
            vm.deal(a, 1 ether);
            _list(2, a);
            vm.prank(a);
            duck.mint{value: 2 * WL}(2);
        }
        _list(2, alice);
        vm.prank(alice);
        vm.expectRevert(UghlyDuck.PhaseSoldOut.selector);
        duck.mint{value: WL}(1);
        assertEq(duck.phaseMinted(2), 50);
    }

    function test_PublicOpenToAllMaxTwo() public {
        duck.setPhase(3);
        vm.startPrank(carol);
        duck.mint{value: 2 * PUB}(2);
        vm.expectRevert(UghlyDuck.WalletLimit.selector);
        duck.mint{value: PUB}(1);
        vm.stopPrank();
        assertEq(duck.balanceOf(carol), 2);
    }

    function test_LimitsArePerPhase() public {
        _list(1, alice);
        _list(2, alice);
        duck.setPhase(1);
        vm.prank(alice);
        duck.mint(1);
        duck.setPhase(2);
        vm.prank(alice);
        duck.mint{value: 2 * WL}(2);
        duck.setPhase(3);
        vm.prank(alice);
        duck.mint{value: 2 * PUB}(2);
        assertEq(duck.balanceOf(alice), 5);
    }

    function test_FullSellThroughNeverAbove111() public {
        // free 10 + whitelist 50 + public fills the rest (51); owner reserve 10 is extra
        duck.setPhase(1);
        for (uint256 i = 0; i < 10; ++i) {
            address a = address(uint160(0x4000 + i));
            _list(1, a);
            vm.prank(a);
            duck.mint(1);
        }
        duck.setPhase(2);
        for (uint256 i = 0; i < 25; ++i) {
            address a = address(uint160(0x5000 + i));
            vm.deal(a, 1 ether);
            _list(2, a);
            vm.prank(a);
            duck.mint{value: 2 * WL}(2);
        }
        duck.setPhase(3);
        for (uint256 i = 0; i < 25; ++i) {
            address a = address(uint160(0x6000 + i));
            vm.deal(a, 1 ether);
            vm.prank(a);
            duck.mint{value: 2 * PUB}(2);
        }
        address a1 = address(uint160(0x7000));
        vm.deal(a1, 1 ether);
        vm.prank(a1);
        duck.mint{value: PUB}(1);
        assertEq(duck.mintedSupply(), 111);
        assertEq(duck.totalSupply(), 121);

        address a2 = address(uint160(0x7001));
        vm.deal(a2, 1 ether);
        vm.prank(a2);
        vm.expectRevert(UghlyDuck.SoldOut.selector);
        duck.mint{value: PUB}(1);
        vm.expectRevert(UghlyDuck.SoldOut.selector);
        duck.ownerMint(bob, 1);
        assertEq(address(duck).balance, 50 * WL + 51 * PUB);
    }

    function test_MintInfo() public {
        _list(2, bob);
        duck.setPhase(2);
        vm.prank(bob);
        duck.mint{value: WL}(1);
        (uint8 ph, uint256 minted, uint256 max, uint256 price, uint256 mpw, uint256 cap, uint256 pm, uint256 um, bool ok) = duck.mintInfo(bob);
        assertEq(ph, 2); assertEq(minted, 1); assertEq(max, 111); assertEq(price, WL);
        assertEq(mpw, 2); assertEq(cap, 50); assertEq(pm, 1); assertEq(um, 1); assertTrue(ok);
        (, , , , , , , , bool ok2) = duck.mintInfo(carol);
        assertFalse(ok2);
    }

    function test_AllowlistRemoveAndCount() public {
        address[] memory l = new address[](3);
        l[0] = alice; l[1] = bob; l[2] = alice; // duplicate counted once
        duck.setAllowlist(2, l, true);
        assertEq(duck.allowlistCount(2), 2);
        address[] memory r = new address[](1);
        r[0] = bob;
        duck.setAllowlist(2, r, false);
        assertEq(duck.allowlistCount(2), 1);
        assertFalse(duck.allowlist(2, bob));
    }

    function test_OnlyOwner() public {
        address[] memory l = new address[](1);
        l[0] = alice;
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.setPhase(3);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.setAllowlist(1, l, true);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.setPhaseConfig(3, 0, 100, 0, false);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.ownerMint(alice, 1);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.withdraw(payable(alice));
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.setBaseURI("x/");
        vm.stopPrank();
    }

    function test_BadPhase() public {
        vm.expectRevert(UghlyDuck.BadPhase.selector);
        duck.setPhase(4);
        vm.expectRevert(UghlyDuck.BadPhase.selector);
        duck.setPhaseConfig(0, 0, 1, 0, false);
    }

    function test_HiddenRevealLock() public {
        duck.setPhase(3);
        vm.prank(alice);
        duck.mint{value: PUB}(1);
        assertEq(duck.tokenURI(1), "https://example.com/hidden.json");
        vm.expectRevert(bytes("reveal first"));
        duck.lockMetadata();
        duck.setBaseURI("https://example.com/metadata/");
        assertEq(duck.tokenURI(1), "https://example.com/metadata/1.json");
        duck.lockMetadata();
        vm.expectRevert(UghlyDuck.Locked.selector);
        duck.setBaseURI("https://evil.example/");
    }

    function test_Withdraw() public {
        duck.setPhase(3);
        vm.prank(alice);
        duck.mint{value: 2 * PUB}(2);
        address payable to = payable(makeAddr("treasury"));
        duck.withdraw(to);
        assertEq(to.balance, 2 * PUB);
        vm.expectRevert(UghlyDuck.NothingToWithdraw.selector);
        duck.withdraw(to);
    }

    function test_ContractWithoutReceiverCannotMint() public {
        duck.setPhase(3);
        NoReceiver c = new NoReceiver();
        vm.deal(address(c), 1 ether);
        vm.prank(address(c));
        vm.expectRevert();
        duck.mint{value: PUB}(1);
    }

    function testFuzz_PublicNeverExceedsSupply(uint8 n) public {
        duck.setPhaseConfig(3, PUB, 1000, 0, false);
        duck.setPhase(3);
        uint256 q = uint256(n) % 130 + 1;
        vm.deal(alice, 1000 ether);
        bool over = q > 111;
        vm.prank(alice);
        if (over) vm.expectRevert(UghlyDuck.SoldOut.selector);
        duck.mint{value: q * PUB}(q);
        assertLe(duck.mintedSupply(), 111);
        assertLe(duck.totalSupply(), 121);
    }

    function test_OwnerReserveMintedAtDeploy() public {
        assertEq(duck.OWNER_RESERVE(), 10);
        assertEq(duck.totalSupply(), 10);
        assertEq(duck.balanceOf(address(this)), 10);
        for (uint256 id = 112; id <= 121; ++id) assertEq(duck.ownerOf(id), address(this));
        vm.expectRevert();
        duck.ownerOf(1); // #1 is still free for the mint
        assertEq(duck.mintedSupply(), 0); // the mint still shows 0 / 111
        (, uint256 minted, uint256 max,,,,,,) = duck.mintInfo(alice);
        assertEq(minted, 0);
        assertEq(max, 111);
    }

    /* ---------------- timed mint ---------------- */

    function test_ScheduleDefaults() public view {
        (uint256 start, uint256 f, uint256 w, uint256 p) = duck.schedule();
        assertEq(start, 0);
        assertEq(f, 30 minutes);
        assertEq(w, 30 minutes);
        assertEq(p, 60 minutes);
    }

    function test_ScheduleRunsPhasesThenCloses() public {
        uint256 t0 = block.timestamp + 100;
        duck.startSchedule(t0);
        assertEq(duck.activePhase(), 0); // not started yet

        vm.warp(t0);
        assertEq(duck.activePhase(), 1);
        _list(1, alice);
        vm.prank(alice);
        duck.mint(1);

        vm.warp(t0 + 30 minutes - 1);
        assertEq(duck.activePhase(), 1);
        vm.warp(t0 + 30 minutes);
        assertEq(duck.activePhase(), 2);
        (uint8 cp,,,,,,,,) = duck.mintInfo(alice);
        assertEq(cp, 2);

        vm.warp(t0 + 60 minutes);
        assertEq(duck.activePhase(), 3);
        vm.prank(bob);
        duck.mint{value: PUB}(1);

        vm.warp(t0 + 120 minutes - 1);
        assertEq(duck.activePhase(), 3);
        vm.warp(t0 + 120 minutes);
        assertEq(duck.activePhase(), 0);
        vm.prank(carol);
        vm.expectRevert(UghlyDuck.MintClosed.selector);
        duck.mint{value: PUB}(1);
    }

    function test_ScheduleStartNowAndManualOverride() public {
        duck.startSchedule(0);
        assertEq(duck.scheduleStart(), block.timestamp);
        assertEq(duck.activePhase(), 1);
        duck.setPhase(3); // manual takes over and stops the timer
        assertEq(duck.scheduleStart(), 0);
        assertEq(duck.activePhase(), 3);
    }

    function test_SetPhaseDurations() public {
        duck.setPhaseDurations(0, 10 minutes, 20 minutes); // skip free mint
        duck.startSchedule(0);
        assertEq(duck.activePhase(), 2);
        vm.warp(block.timestamp + 10 minutes);
        assertEq(duck.activePhase(), 3);
        vm.warp(block.timestamp + 20 minutes);
        assertEq(duck.activePhase(), 0);
    }

    function test_ScheduleOnlyOwner() public {
        vm.startPrank(alice);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.startSchedule(0);
        vm.expectRevert(abi.encodeWithSelector(Ownable.OwnableUnauthorizedAccount.selector, alice));
        duck.setPhaseDurations(1, 1, 1);
        vm.stopPrank();
    }
}
