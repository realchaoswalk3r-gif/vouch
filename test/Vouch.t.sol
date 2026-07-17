// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {Vouch} from "../src/Vouch.sol";

contract VouchTest is Test {
    Vouch internal vouch;

    address internal host = makeAddr("host");
    address internal alice = makeAddr("alice");
    address internal bob = makeAddr("bob");
    address internal carol = makeAddr("carol");

    uint256 internal constant STAKE = 1 ether;
    uint64 internal joinDeadline;
    uint64 internal eventTime;
    uint64 internal checkInDeadline;

    function setUp() public {
        vouch = new Vouch();
        joinDeadline = uint64(block.timestamp + 1 days);
        eventTime = uint64(block.timestamp + 2 days);
        checkInDeadline = uint64(block.timestamp + 2 days + 1 hours);

        vm.deal(host, 100 ether);
        vm.deal(alice, 100 ether);
        vm.deal(bob, 100 ether);
        vm.deal(carol, 100 ether);
    }

    function test_CreatePactJoinsAndFundsCreator() public {
        uint256 pactId = _createPact();
        Vouch.Pact memory pact = vouch.getPact(pactId);
        (bool joined,,,) = vouch.participants(pactId, host);

        assertEq(pact.creator, host);
        assertEq(pact.stakeAmount, STAKE);
        assertEq(pact.participantCount, 1);
        assertTrue(joined);
        assertEq(address(vouch).balance, STAKE);
    }

    function test_RevertCreateWithInvalidConfiguration() public {
        vm.startPrank(host);

        vm.expectRevert(Vouch.InvalidStake.selector);
        vouch.createPact("Dinner", "", joinDeadline, eventTime, checkInDeadline, 5);

        vm.expectRevert(Vouch.InvalidDeadlines.selector);
        vouch.createPact{value: STAKE}("Dinner", "", eventTime, joinDeadline, checkInDeadline, 5);

        vm.expectRevert(Vouch.InvalidParticipantLimit.selector);
        vouch.createPact{value: STAKE}("Dinner", "", joinDeadline, eventTime, checkInDeadline, 1);

        vm.expectRevert(Vouch.InvalidMetadata.selector);
        vouch.createPact{value: STAKE}("", "", joinDeadline, eventTime, checkInDeadline, 5);

        vm.stopPrank();
    }

    function test_JoinPactWithExactStake() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);

        Vouch.Pact memory pact = vouch.getPact(pactId);
        (bool joined,,, bytes32 commitment) = vouch.participants(pactId, alice);

        assertTrue(joined);
        assertEq(commitment, _commitment(alice));
        assertEq(pact.participantCount, 2);
        assertEq(address(vouch).balance, 2 * STAKE);
    }

    function test_RevertJoinForWrongStakeDuplicateLateOrFull() public {
        uint256 pactId = _createPactWithLimit(2);

        vm.prank(alice);
        vm.expectRevert(Vouch.IncorrectStake.selector);
        vouch.joinPact{value: STAKE / 2}(pactId, _commitment(alice));

        _join(pactId, alice);

        vm.prank(alice);
        vm.expectRevert(Vouch.AlreadyJoined.selector);
        vouch.joinPact{value: STAKE}(pactId, _commitment(alice));

        vm.prank(bob);
        vm.expectRevert(Vouch.PactFull.selector);
        vouch.joinPact{value: STAKE}(pactId, _commitment(bob));

        uint256 secondPact = _createPact();
        vm.warp(joinDeadline + 1);
        vm.prank(bob);
        vm.expectRevert(Vouch.JoinClosed.selector);
        vouch.joinPact{value: STAKE}(secondPact, _commitment(bob));
    }

    function test_RevertJoinWithInvalidOrDuplicateCommitment() public {
        uint256 pactId = _createPact();

        vm.prank(alice);
        vm.expectRevert(Vouch.InvalidAttendanceCommitment.selector);
        vouch.joinPact{value: STAKE}(pactId, bytes32(0));

        _join(pactId, alice);
        vm.prank(bob);
        vm.expectRevert(Vouch.AttendanceCommitmentInUse.selector);
        vouch.joinPact{value: STAKE}(pactId, _commitment(alice));
    }

    function test_HostVerifiesCommittedGuestCode() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        vm.warp(eventTime);

        vm.prank(host);
        vouch.checkInGuest(pactId, _code(alice));

        (, bool checkedIn,,) = vouch.participants(pactId, alice);
        assertTrue(checkedIn);
        assertEq(vouch.getPact(pactId).attendeeCount, 1);
    }

    function test_RevertInvalidCheckIn() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);

        vm.prank(host);
        vm.expectRevert(Vouch.CheckInClosed.selector);
        vouch.checkInGuest(pactId, _code(alice));

        vm.warp(eventTime);

        vm.prank(bob);
        vm.expectRevert(Vouch.NotCreator.selector);
        vouch.checkInGuest(pactId, _code(alice));

        vm.prank(host);
        vm.expectRevert(Vouch.InvalidAttendanceCode.selector);
        vouch.checkInGuest(pactId, bytes32(uint256(123)));

        vm.prank(host);
        vouch.checkInGuest(pactId, _code(alice));

        vm.prank(host);
        vm.expectRevert(Vouch.AlreadyCheckedIn.selector);
        vouch.checkInGuest(pactId, _code(alice));
    }

    function test_GuestCanUseOwnCodeAsSafetyFallback() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        vm.warp(eventTime);

        vm.prank(alice);
        vouch.checkIn(pactId, _code(alice));

        (, bool checkedIn,,) = vouch.participants(pactId, alice);
        assertTrue(checkedIn);
    }

    function test_RevertGuestSelfCheckWithWrongCodeOrOutsideWindow() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);

        vm.prank(alice);
        vm.expectRevert(Vouch.CheckInClosed.selector);
        vouch.checkIn(pactId, _code(alice));

        vm.warp(eventTime);
        vm.prank(alice);
        vm.expectRevert(Vouch.InvalidAttendanceCode.selector);
        vouch.checkIn(pactId, _code(bob));

        vm.warp(checkInDeadline + 1);
        vm.prank(alice);
        vm.expectRevert(Vouch.CheckInClosed.selector);
        vouch.checkIn(pactId, _code(alice));
    }

    function test_HostCheckInRequiresCreatorAndEventWindow() public {
        uint256 pactId = _createPact();

        vm.prank(host);
        vm.expectRevert(Vouch.CheckInClosed.selector);
        vouch.checkInHost(pactId);

        vm.warp(eventTime);
        vm.prank(alice);
        vm.expectRevert(Vouch.NotCreator.selector);
        vouch.checkInHost(pactId);

        vm.prank(host);
        vouch.checkInHost(pactId);

        (, bool checkedIn,,) = vouch.participants(pactId, host);
        assertTrue(checkedIn);
    }

    function test_AttendanceCodesCannotCheckInGuestInAnotherPact() public {
        uint256 firstPact = _createPact();
        _join(firstPact, alice);
        uint256 secondPact = _createPact();
        _join(secondPact, bob);
        vm.warp(eventTime);

        vm.prank(host);
        vm.expectRevert(Vouch.InvalidAttendanceCode.selector);
        vouch.checkInGuest(secondPact, _code(alice));

        vm.prank(host);
        vouch.checkInGuest(firstPact, _code(alice));

        (, bool aliceCheckedIn,,) = vouch.participants(firstPact, alice);
        (, bool bobCheckedIn,,) = vouch.participants(secondPact, bob);
        assertTrue(aliceCheckedIn);
        assertFalse(bobCheckedIn);
    }

    function test_AllAttendeesRecoverTheirStake() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _checkIn(pactId, host);
        _checkIn(pactId, alice);
        _checkIn(pactId, bob);
        _finalize(pactId);

        uint256 hostBefore = host.balance;
        uint256 aliceBefore = alice.balance;
        uint256 bobBefore = bob.balance;

        vm.prank(host);
        vouch.claim(pactId);
        vm.prank(alice);
        vouch.claim(pactId);
        vm.prank(bob);
        vouch.claim(pactId);

        assertEq(host.balance - hostBefore, STAKE);
        assertEq(alice.balance - aliceBefore, STAKE);
        assertEq(bob.balance - bobBefore, STAKE);
        assertEq(address(vouch).balance, 0);
    }

    function test_AllAttendeesIncludingHostSplitNoShowDeposits() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _join(pactId, carol);
        _checkIn(pactId, host);
        _checkIn(pactId, alice);
        _checkIn(pactId, bob);
        _finalize(pactId);

        uint256 firstBonus = STAKE / 3;
        assertEq(vouch.claimableAmount(pactId, host), STAKE + firstBonus);
        assertEq(vouch.claimableAmount(pactId, alice), STAKE + firstBonus);

        uint256 hostBefore = host.balance;
        uint256 aliceBefore = alice.balance;
        uint256 bobBefore = bob.balance;

        vm.prank(host);
        vouch.claim(pactId);
        vm.prank(alice);
        vouch.claim(pactId);
        vm.prank(bob);
        vouch.claim(pactId);

        assertEq(host.balance - hostBefore, STAKE + firstBonus);
        assertEq(alice.balance - aliceBefore, STAKE + firstBonus);
        assertEq(bob.balance - bobBefore, STAKE + (STAKE - (2 * firstBonus)));
        assertEq(address(vouch).balance, 0);
    }

    function test_CreatorNoShowStakeRewardsGuests() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _checkIn(pactId, alice);
        _checkIn(pactId, bob);
        _finalize(pactId);

        assertEq(vouch.claimableAmount(pactId, host), 0);
        assertEq(vouch.claimableAmount(pactId, alice), STAKE + (STAKE / 2));

        _claimAndAssertAmount(pactId, alice, STAKE + (STAKE / 2));
        _claimAndAssertAmount(pactId, bob, STAKE + (STAKE / 2));
        assertEq(address(vouch).balance, 0);
    }

    function test_RoundingRemainderIsFullyDistributed() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _join(pactId, carol);
        _checkIn(pactId, alice);
        _checkIn(pactId, bob);
        _checkIn(pactId, carol);
        _finalize(pactId);

        vm.prank(alice);
        vouch.claim(pactId);
        vm.prank(bob);
        vouch.claim(pactId);
        vm.prank(carol);
        vouch.claim(pactId);

        assertEq(address(vouch).balance, 0);
    }

    function test_NoGuestCheckInRefundsEveryone() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _checkIn(pactId, host);
        _finalize(pactId);

        Vouch.Pact memory pact = vouch.getPact(pactId);
        assertTrue(pact.refundAll);

        _claimAndAssertAmount(pactId, host, STAKE);
        _claimAndAssertAmount(pactId, alice, STAKE);
        _claimAndAssertAmount(pactId, bob, STAKE);
        assertEq(address(vouch).balance, 0);
    }

    function test_NoCheckInsRefundsEveryone() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _finalize(pactId);

        assertTrue(vouch.getPact(pactId).refundAll);
        _claimAndAssertAmount(pactId, host, STAKE);
        _claimAndAssertAmount(pactId, alice, STAKE);
    }

    function test_NoShowCannotClaimAndAttendeeCannotClaimTwice() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);
        _join(pactId, bob);
        _checkIn(pactId, alice);
        _finalize(pactId);

        vm.prank(bob);
        vm.expectRevert(Vouch.NothingToClaim.selector);
        vouch.claim(pactId);

        vm.prank(alice);
        vouch.claim(pactId);

        vm.prank(alice);
        vm.expectRevert(Vouch.AlreadyClaimed.selector);
        vouch.claim(pactId);
    }

    function test_CancelledPactRefundsEachParticipant() public {
        uint256 pactId = _createPact();
        _join(pactId, alice);

        vm.prank(host);
        vouch.cancelPact(pactId);

        _claimAndAssertAmount(pactId, host, STAKE);
        _claimAndAssertAmount(pactId, alice, STAKE);
        assertEq(address(vouch).balance, 0);
    }

    function test_OnlyCreatorCanCancelAndOnlyBeforeEvent() public {
        uint256 pactId = _createPact();

        vm.prank(alice);
        vm.expectRevert(Vouch.NotCreator.selector);
        vouch.cancelPact(pactId);

        vm.warp(eventTime);
        vm.prank(host);
        vm.expectRevert(Vouch.TooLateToCancel.selector);
        vouch.cancelPact(pactId);
    }

    function test_CannotFinalizeBeforeWindowClosesOrTwice() public {
        uint256 pactId = _createPact();

        vm.expectRevert(Vouch.TooEarlyToFinalize.selector);
        vouch.finalizePact(pactId);

        _finalize(pactId);

        vm.expectRevert(Vouch.PactNotOpen.selector);
        vouch.finalizePact(pactId);
    }

    function _createPact() internal returns (uint256 pactId) {
        return _createPactWithLimit(5);
    }

    function _createPactWithLimit(uint32 limit) internal returns (uint256 pactId) {
        vm.prank(host);
        pactId = vouch.createPact{value: STAKE}(
            "Friday dinner", "https://example.com/friday-dinner", joinDeadline, eventTime, checkInDeadline, limit
        );
    }

    function _join(uint256 pactId, address account) internal {
        vm.prank(account);
        vouch.joinPact{value: STAKE}(pactId, _commitment(account));
    }

    function _checkIn(uint256 pactId, address account) internal {
        vm.warp(eventTime);
        vm.prank(host);
        if (account == host) vouch.checkInHost(pactId);
        else vouch.checkInGuest(pactId, _code(account));
    }

    function _code(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked("attendance-code", account));
    }

    function _commitment(address account) internal pure returns (bytes32) {
        return keccak256(abi.encodePacked(_code(account)));
    }

    function _finalize(uint256 pactId) internal {
        vm.warp(checkInDeadline + 1);
        vouch.finalizePact(pactId);
    }

    function _claimAndAssertAmount(uint256 pactId, address account, uint256 expected) internal {
        uint256 balanceBefore = account.balance;
        vm.prank(account);
        vouch.claim(pactId);
        assertEq(account.balance - balanceBefore, expected);
    }
}
