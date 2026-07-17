const contractErrors: Array<[string, string]> = [
  ["IncorrectStake", "The deposit amount doesn’t match this Vouch."],
  ["JoinClosed", "Joining is closed."],
  ["InvalidAttendanceCode", "That attendance code does not match a guest in this Vouch."],
  ["AttendanceCommitmentInUse", "That attendance code is already assigned in this Vouch."],
  ["AlreadyCheckedIn", "This wallet is already checked in."],
  ["NotCreator", "Only the Vouch host can do that."],
  ["CheckInClosed", "The check-in window is not open."],
];

export function transactionError(error: unknown) {
  if (!(error instanceof Error)) return "Transaction failed.";

  if (error.message.includes("User rejected") || error.message.includes("User denied")) {
    return "Transaction cancelled in your wallet.";
  }

  const knownError = contractErrors.find(([name]) => error.message.includes(name));
  return knownError?.[1] ?? error.message.split("\n")[0];
}
