// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Vouch} from "../src/Vouch.sol";

contract AdversarialParticipant {
    Vouch private immutable vouch;
    uint256 private pactId;

    bool public attemptReentry;
    bool public reentryBlocked;
    bool public rejectPayment;

    constructor(Vouch vouch_) {
        vouch = vouch_;
    }

    function join(uint256 pactId_, uint256 stake, bytes32 attendanceCode) external {
        pactId = pactId_;
        vouch.joinPact{value: stake}(pactId_, keccak256(abi.encodePacked(attendanceCode)));
    }

    function checkIn(bytes32 secret) external {
        vouch.checkIn(pactId, secret);
    }

    function claim() external returns (uint256) {
        return vouch.claim(pactId);
    }

    function setAttemptReentry(bool enabled) external {
        attemptReentry = enabled;
    }

    function setRejectPayment(bool enabled) external {
        rejectPayment = enabled;
    }

    receive() external payable {
        if (rejectPayment) revert("payment rejected");
        if (attemptReentry) {
            try vouch.claim(pactId) returns (uint256) {}
            catch {
                reentryBlocked = true;
            }
        }
    }
}

contract VouchAuditTest is Test {
    Vouch internal vouch;

    address internal host = makeAddr("audit-host");
    uint64 internal joinDeadline;
    uint64 internal eventTime;
    uint64 internal checkInDeadline;

    function setUp() public {
        vouch = new Vouch();
        joinDeadline = uint64(block.timestamp + 1 days);
        eventTime = uint64(block.timestamp + 2 days);
        checkInDeadline = uint64(block.timestamp + 2 days + 1 hours);
        vm.deal(host, 1_000 ether);
    }

    function testFuzz_SettlementConservesAllDeposits(
        uint96 rawStake,
        uint8 rawParticipantCount,
        uint16 attendanceMask,
        uint256 claimOrderSeed
    ) public {
        uint256 stake = bound(uint256(rawStake), 1, 100 ether);
        uint32 participantCount = (rawParticipantCount % 9) + 2;
        address[] memory accounts = new address[](participantCount);
        accounts[0] = host;

        vm.prank(host);
        uint256 pactId =
            vouch.createPact{value: stake}("Fuzz pact", "", joinDeadline, eventTime, checkInDeadline, participantCount);

        for (uint256 i = 1; i < participantCount; i++) {
            address account = vm.addr(0x1000 + i);
            accounts[i] = account;
            vm.deal(account, stake);
            vm.prank(account);
            vouch.joinPact{value: stake}(pactId, _commitment(account));
        }

        vm.warp(eventTime);
        for (uint256 i = 0; i < participantCount; i++) {
            if ((uint256(attendanceMask) & (2 ** i)) == 0) continue;
            vm.prank(host);
            if (i == 0) vouch.checkInHost(pactId);
            else vouch.checkInGuest(pactId, _code(accounts[i]));
        }

        vm.warp(checkInDeadline + 1);
        vouch.finalizePact(pactId);

        uint256 totalDeposited = stake * participantCount;
        for (uint256 i = participantCount - 1; i > 0; i--) {
            uint256 j = uint256(keccak256(abi.encode(claimOrderSeed, i))) % (i + 1);
            (accounts[i], accounts[j]) = (accounts[j], accounts[i]);
        }

        uint256 totalClaimed;
        for (uint256 i = 0; i < participantCount; i++) {
            uint256 claimable = vouch.claimableAmount(pactId, accounts[i]);
            if (claimable == 0) continue;
            vm.prank(accounts[i]);
            totalClaimed += vouch.claim(pactId);
        }

        assertEq(totalClaimed, totalDeposited, "settlement did not conserve deposits");
        assertEq(address(vouch).balance, 0, "settlement left funds behind");
    }

    function test_DeadlineBoundariesAreExact() public {
        uint256 pactId = _createPact(1 ether, 4);
        address alice = makeAddr("boundary-alice");
        address bob = makeAddr("boundary-bob");
        vm.deal(alice, 1 ether);
        vm.deal(bob, 1 ether);

        vm.warp(joinDeadline);
        vm.prank(alice);
        vouch.joinPact{value: 1 ether}(pactId, _commitment(alice));

        vm.warp(joinDeadline + 1);
        vm.prank(bob);
        vm.expectRevert(Vouch.JoinClosed.selector);
        vouch.joinPact{value: 1 ether}(pactId, _commitment(bob));

        vm.warp(eventTime);
        vm.prank(host);
        vouch.checkInHost(pactId);

        vm.warp(checkInDeadline);
        vm.prank(host);
        vouch.checkInGuest(pactId, _code(alice));

        vm.expectRevert(Vouch.TooEarlyToFinalize.selector);
        vouch.finalizePact(pactId);

        vm.warp(checkInDeadline + 1);
        vouch.finalizePact(pactId);
    }

    function test_ClosedPactAndUnknownIdsRejectEveryLifecycleAction() public {
        uint256 pactId = _createPact(1 ether, 3);
        address alice = makeAddr("closed-alice");
        address outsider = makeAddr("closed-outsider");
        vm.deal(alice, 1 ether);
        vm.deal(outsider, 1 ether);

        vm.prank(alice);
        vouch.joinPact{value: 1 ether}(pactId, _commitment(alice));
        vm.prank(host);
        vouch.cancelPact(pactId);

        address[] memory participants = vouch.getParticipants(pactId);
        assertEq(participants.length, 2);
        assertEq(participants[0], host);
        assertEq(participants[1], alice);

        vm.prank(outsider);
        vm.expectRevert(Vouch.PactNotOpen.selector);
        vouch.joinPact{value: 1 ether}(pactId, _commitment(outsider));

        vm.prank(host);
        vm.expectRevert(Vouch.PactNotOpen.selector);
        vouch.checkInHost(pactId);

        vm.prank(host);
        vm.expectRevert(Vouch.PactNotOpen.selector);
        vouch.cancelPact(pactId);

        vm.expectRevert(Vouch.PactNotOpen.selector);
        vouch.finalizePact(pactId);

        vm.prank(outsider);
        vm.expectRevert(Vouch.NotParticipant.selector);
        vouch.claim(pactId);

        vm.expectRevert(Vouch.PactNotFound.selector);
        vouch.getPact(pactId + 1);
        vm.expectRevert(Vouch.PactNotFound.selector);
        vouch.getParticipants(pactId + 1);
        vm.expectRevert(Vouch.PactNotFound.selector);
        vouch.claimableAmount(pactId + 1, host);
    }

    function test_CreateRejectsValuesAboveEveryUpperBound() public {
        vm.deal(host, uint256(type(uint96).max) + 1);
        vm.startPrank(host);

        vm.expectRevert(Vouch.InvalidStake.selector);
        vouch.createPact{value: uint256(type(uint96).max) + 1}(
            "Dinner", "", joinDeadline, eventTime, checkInDeadline, 5
        );

        vm.expectRevert(Vouch.InvalidParticipantLimit.selector);
        vouch.createPact{value: 1 ether}("Dinner", "", joinDeadline, eventTime, checkInDeadline, 11);

        vm.expectRevert(Vouch.InvalidMetadata.selector);
        vouch.createPact{value: 1 ether}(new string(81), "", joinDeadline, eventTime, checkInDeadline, 5);

        vm.expectRevert(Vouch.InvalidMetadata.selector);
        vouch.createPact{value: 1 ether}("Dinner", new string(257), joinDeadline, eventTime, checkInDeadline, 5);

        vm.stopPrank();
    }

    function test_ReentrantRecipientCannotClaimTwice() public {
        uint256 stake = 1 ether;
        uint256 pactId = _createPact(stake, 3);
        AdversarialParticipant attacker = new AdversarialParticipant(vouch);
        address noShow = makeAddr("reentry-no-show");
        vm.deal(address(attacker), stake);
        vm.deal(noShow, stake);

        bytes32 attackerCode = _code(address(attacker));
        attacker.join(pactId, stake, attackerCode);
        vm.prank(noShow);
        vouch.joinPact{value: stake}(pactId, _commitment(noShow));

        vm.warp(eventTime);
        vm.prank(host);
        vouch.checkInHost(pactId);
        vm.prank(host);
        vouch.checkInGuest(pactId, attackerCode);

        vm.warp(checkInDeadline + 1);
        vouch.finalizePact(pactId);
        attacker.setAttemptReentry(true);
        attacker.claim();

        assertTrue(attacker.reentryBlocked());
        assertEq(address(attacker).balance, stake + (stake / 2));
        (,, bool claimed,) = vouch.participants(pactId, address(attacker));
        assertTrue(claimed);
    }

    function test_RevertingRecipientCannotBlockOtherClaimsAndCanRetry() public {
        uint256 stake = 1 ether;
        uint256 pactId = _createPact(stake, 2);
        AdversarialParticipant recipient = new AdversarialParticipant(vouch);
        vm.deal(address(recipient), stake);
        recipient.join(pactId, stake, _code(address(recipient)));

        vm.prank(host);
        vouch.cancelPact(pactId);
        recipient.setRejectPayment(true);

        vm.expectRevert(Vouch.TransferFailed.selector);
        recipient.claim();
        (,, bool claimedAfterFailure,) = vouch.participants(pactId, address(recipient));
        assertFalse(claimedAfterFailure, "failed transfer consumed the claim");

        vm.prank(host);
        vouch.claim(pactId);
        assertEq(host.balance, 1_000 ether);

        recipient.setRejectPayment(false);
        recipient.claim();
        assertEq(address(recipient).balance, stake);
        assertEq(address(vouch).balance, 0);
    }

    function _createPact(uint256 stake, uint32 limit) internal returns (uint256 pactId) {
        vm.prank(host);
        pactId = vouch.createPact{value: stake}("Audit pact", "", joinDeadline, eventTime, checkInDeadline, limit);
    }

    function _code(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("audit-attendance-code", account));
    }

    function _commitment(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(_code(account)));
    }
}
