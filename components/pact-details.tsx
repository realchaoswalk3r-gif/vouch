import {
  CalendarDays,
  Check,
  Clock3,
  ExternalLink,
  ShieldCheck,
  Users,
  Wallet,
  X,
} from "lucide-react";
import type { Address } from "viem";
import { formatCountdown, formatDate, formatMon, shortAddress } from "@/lib/format";

export type PactDetailsData = Readonly<{
  creator: Address;
  stakeAmount: bigint;
  joinDeadline: bigint;
  eventTime: bigint;
  checkInDeadline: bigint;
  maxParticipants: number;
  participantCount: number;
  attendeeCount: number;
  status: number;
  eventURI: string;
}>;

export type ParticipantRow = {
  address: Address;
  checkedIn: boolean;
  claimed: boolean;
  isHost: boolean;
};

type PactDetailsProps = {
  pact: PactDetailsData;
  participants: ParticipantRow[];
  now: number;
};

export function PactDetails({ pact, participants, now }: PactDetailsProps) {
  const eventURL = /^https?:\/\//i.test(pact.eventURI) ? pact.eventURI : undefined;

  return (
    <div className="pact-main">
      <section className="pact-summary-card">
        <div className="summary-cell">
          <CalendarDays />
          <span>Event</span>
          <strong>{formatDate(pact.eventTime)}</strong>
          <small>{formatCountdown(pact.eventTime, now)}</small>
        </div>
        <div className="summary-cell">
          <Wallet />
          <span>Deposit</span>
          <strong>{formatMon(pact.stakeAmount)}</strong>
          <small>Claim it back after check-in closes</small>
        </div>
        <div className="summary-cell">
          <Users />
          <span>People</span>
          <strong>
            {pact.participantCount.toString()} / {pact.maxParticipants.toString()}
          </strong>
          <small>{pact.attendeeCount.toString()} checked in</small>
        </div>
      </section>

      <section className="rules-card">
        <div className="card-heading">
          <div>
            <span className="card-kicker">Rules onchain</span>
            <h2>These won’t change.</h2>
          </div>
          <ShieldCheck />
        </div>
        <div className="rule-list">
          <div>
            <span>01</span>
            <p>Join before <strong>{formatDate(pact.joinDeadline)}</strong>.</p>
          </div>
          <div>
            <span>02</span>
            <p>
              Check in between <strong>{formatDate(pact.eventTime)}</strong> and{" "}
              <strong>{formatDate(pact.checkInDeadline)}</strong>.
            </p>
          </div>
          <div>
            <span>03</span>
            <p>
              Everyone who checks in, including the host, gets their deposit back and splits the
              no-show pool.
            </p>
          </div>
          <div>
            <span>04</span>
            <p>If no guest checks in, everyone can claim a full refund.</p>
          </div>
        </div>
        {eventURL && (
          <a className="event-link" href={eventURL} target="_blank" rel="noreferrer">
            <ExternalLink size={16} /> Open original event page
          </a>
        )}
      </section>

      <section className="people-card">
        <div className="card-heading">
          <div>
            <span className="card-kicker">Participants</span>
            <h2>Wallets in this Vouch</h2>
          </div>
          <span className="people-count">{pact.participantCount.toString()}</span>
        </div>
        <div className="participant-list">
          {participants.map((participant) => (
            <div className="participant-row" key={participant.address}>
              <div className="avatar">{participant.address.slice(2, 4).toUpperCase()}</div>
              <div className="participant-address">
                <strong>{shortAddress(participant.address, 6)}</strong>
                {participant.isHost && <small>HOST</small>}
              </div>
              <div className="participant-badges">
                {participant.checkedIn && (
                  <span className="mini-badge success">
                    <Check size={13} /> Checked in
                  </span>
                )}
                {participant.claimed && (
                  <span className="mini-badge">
                    <Wallet size={13} /> Claimed
                  </span>
                )}
                {!participant.checkedIn && pact.status === 2 && (
                  <span className="mini-badge missed">
                    <X size={13} /> Missed event
                  </span>
                )}
                {!participant.checkedIn && !participant.claimed && pact.status !== 2 && (
                  <span className="mini-badge muted">
                    <Clock3 size={13} /> Waiting
                  </span>
                )}
              </div>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
