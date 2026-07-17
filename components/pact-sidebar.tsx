import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Link2,
  LoaderCircle,
  ShieldCheck,
  UserRoundCheck,
  X,
} from "lucide-react";
import type { ReactNode } from "react";
import type { Hex } from "viem";
import { monadTestnet } from "@/lib/chain";

export type PactAction = {
  title?: string;
  description?: ReactNode;
  success?: string;
  button?: {
    label: ReactNode;
    run: () => void;
  };
};

type TransactionState = {
  status: "idle" | "wallet" | "chain" | "done";
  label: string;
  hash?: Hex;
  error?: string;
};

type HostVerifier = {
  code: string;
  error?: string;
  onChange: (code: string) => void;
  onVerify: () => void;
};

type PactSidebarProps = {
  action: PactAction;
  transaction: TransactionState;
  attendanceCode?: string;
  hostVerifier?: HostVerifier;
  inviteURL: string;
  copied?: "code" | "invite";
  onCopy: (value: string, label: "code" | "invite") => void;
  canCancel: boolean;
  onCancel: () => void;
};

export function PactSidebar({
  action,
  transaction,
  attendanceCode,
  hostVerifier,
  inviteURL,
  copied,
  onCopy,
  canCancel,
  onCancel,
}: PactSidebarProps) {
  const pending = transaction.status === "wallet" || transaction.status === "chain";

  return (
    <aside className="pact-sidebar">
      <section className="action-card">
        <span className="card-kicker">Your next action</span>
        {action.success ? (
          <div className="success-message">
            <CheckCircle2 /> {action.success}
          </div>
        ) : (
          <>
            <h2>{action.title}</h2>
            <p>{action.description}</p>
          </>
        )}

        {action.button && (
          <button
            className="button button-primary button-block"
            disabled={pending}
            onClick={action.button.run}
          >
            {action.button.label}
          </button>
        )}

        {pending && (
          <div className="tx-progress">
            <LoaderCircle className="spin" />
            <div>
              <strong>
                {transaction.status === "wallet" ? "Confirm in wallet" : `${transaction.label}…`}
              </strong>
              <span>
                {transaction.status === "chain"
                  ? "Waiting for Monad confirmation"
                  : "Review the transaction details"}
              </span>
            </div>
          </div>
        )}
        {transaction.status === "done" && (
          <div className="success-message">
            <CheckCircle2 /> Transaction confirmed.
          </div>
        )}
        {transaction.error && (
          <div className="form-error" role="alert">
            {transaction.error}
          </div>
        )}
        {transaction.hash && (
          <a
            className="tx-link"
            href={`${monadTestnet.blockExplorers.default.url}/tx/${transaction.hash}`}
            target="_blank"
            rel="noreferrer"
          >
            View transaction <ArrowUpRight size={14} />
          </a>
        )}
      </section>

      {attendanceCode && (
        <section className="attendance-code-card">
          <div className="code-heading">
            <KeyRound />
            <div>
              <span className="card-kicker">Your attendance code</span>
              <h3>Give this to the host</h3>
            </div>
          </div>
          <div className="attendance-code">{attendanceCode}</div>
          <div className="code-safety">
            <ShieldCheck size={18} />
            <span>
              This is not a wallet key. Show it only to the host and keep it until you’re checked
              in.
            </span>
          </div>
          <button
            className="button button-ghost button-block"
            onClick={() => onCopy(attendanceCode, "code")}
          >
            <Copy size={16} />
            {copied === "code" ? "Copied" : "Copy code"}
          </button>
        </section>
      )}

      {hostVerifier && (
        <section className="verify-code-card">
          <div className="code-heading">
            <UserRoundCheck />
            <div>
              <span className="card-kicker">Host verification</span>
              <h3>Check in a guest</h3>
            </div>
          </div>
          <p>Enter the code they show you. Vouch checks in the wallet that joined with it.</p>
          <label className="field compact">
            <span>Guest attendance code</span>
            <input
              value={hostVerifier.code}
              onChange={(event) => hostVerifier.onChange(event.target.value)}
              placeholder="ABCD-EFGH-JKLM-NPQR"
              autoCapitalize="characters"
              autoComplete="off"
              spellCheck={false}
              maxLength={19}
            />
          </label>
          {hostVerifier.error && (
            <div className="form-error" role="alert">
              {hostVerifier.error}
            </div>
          )}
          <button
            className="button button-primary button-block"
            disabled={pending || hostVerifier.code.length < 19}
            onClick={hostVerifier.onVerify}
          >
            <UserRoundCheck size={17} /> Verify guest
          </button>
          <small className="verification-note">You’ll approve one testnet transaction per guest.</small>
        </section>
      )}

      <section className="share-card">
        <div>
          <Link2 />
          <span className="card-kicker">Invite link</span>
        </div>
        <p>Send this link before joining closes.</p>
        <button
          className="button button-ghost button-block"
          disabled={!inviteURL}
          onClick={() => onCopy(inviteURL, "invite")}
        >
          <Copy size={16} />
          {copied === "invite" ? "Copied" : "Copy invite"}
        </button>
      </section>

      {canCancel && (
        <button className="cancel-button" disabled={pending} onClick={onCancel}>
          <X size={15} /> Cancel Vouch and open refunds
        </button>
      )}
    </aside>
  );
}
