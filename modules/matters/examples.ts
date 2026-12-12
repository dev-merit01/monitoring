// Synthetic seed data for a clean demonstration tenant. All dates are fixed to
// the 8 July 2026 review so replaying the demo produces the same register.
import type { BoardAction, Matter } from '../../packages/shared/board'

type Body = 'Board' | 'Audit' | 'Finance' | 'People'
type Stage =
  | 'open'
  | 'progress'
  | 'pending'
  | 'returned'
  | 'awaiting'
  | 'closed'
  | 'deferred'
  | 'chronic'
type Example = readonly [
  title: string,
  owner: string,
  body: Body,
  stage: Stage,
  due: string,
  action: string,
  expectedEvidence: string,
]

const briefings: readonly Example[] = [
  [
    'Test the outside broadcast standby link',
    'studio',
    'Board',
    'pending',
    '2026-07-10',
    'Test failover during a rehearsal',
    'Timestamped link test and engineer sign-off',
  ],
  [
    'Sign off the generator fuel log',
    'studio',
    'Finance',
    'awaiting',
    '2026-07-03',
    'Match fuel issuances to generator run hours',
    'Reconciled run-hour and fuel ledger',
  ],
  [
    'Restore missing archive catalogue entries',
    'digital',
    'Audit',
    'chronic',
    '2026-06-22',
    'Recover the missing catalogue references',
    'Cross-check of recovered entries against the archive inventory',
  ],
  [
    'Update night-shift transport procedures',
    'hr',
    'People',
    'returned',
    '2026-07-06',
    'Confirm the transport arrangements with shift supervisors',
    'Signed procedure covering each shift handover',
  ],
  [
    'Review the programme rights renewal diary',
    'finance',
    'Finance',
    'progress',
    '2026-07-21',
    'Reconcile upcoming renewals against active agreements',
    'Contract renewal diary reviewed by the rights officer',
  ],
  [
    'Schedule transcription for regional interviews',
    'outreach',
    'Board',
    'open',
    '2026-07-16',
    'Agree a transcription schedule with regional producers',
    'Producer-approved schedule by programme',
  ],
  [
    'Complete the studio cabling repair',
    'studio',
    'Audit',
    'closed',
    '2026-06-29',
    'Check each replaced line under load',
    'Cable test sheet with technician signature',
  ],
  [
    'Retest the continuity studio changeover',
    'studio',
    'Board',
    'deferred',
    '2026-07-30',
    'Run the changeover after the maintenance window',
    'Time-stamped rehearsal log and changeover timings',
  ],
  [
    'Check that interview consent forms are filed',
    'research',
    'Audit',
    'pending',
    '2026-07-13',
    'Sample the consent records for commissioned interviews',
    'Sample register with missing forms reconciled',
  ],
  [
    'Review training selection criteria',
    'hr',
    'People',
    'progress',
    '2026-07-17',
    'Align the selection criteria with the approved training plan',
    'Selection checklist approved by department heads',
  ],
  [
    'Validate mobile contribution invoices',
    'finance',
    'Finance',
    'returned',
    '2026-07-09',
    'Verify airtime charges against booked contributions',
    'Matched invoice and transmission log with variance notes',
  ],
  [
    'Refresh the election coverage contact tree',
    'outreach',
    'Board',
    'closed',
    '2026-06-30',
    'Confirm the duty contacts for regional bulletins',
    'Verified contact-tree test sheet',
  ],
  [
    'Review retention of contributor recordings',
    'digital',
    'Audit',
    'open',
    '2026-07-24',
    'Identify recordings whose retention review falls due',
    'Inventory with deletion or retention decisions',
  ],
  [
    'Record approval of the acting appointments',
    'hr',
    'Board',
    'awaiting',
    '2026-07-02',
    'Check the approval references for acting appointments',
    'Restricted appointments register with authority references',
  ],
  [
    'Confirm procurement lead times for microphones',
    'finance',
    'Finance',
    'progress',
    '2026-07-15',
    'Check delivery dates against production bookings',
    'Supplier confirmation with booking cross-reference',
  ],
  [
    'Obtain sign-off for the evacuation drill',
    'hr',
    'People',
    'pending',
    '2026-07-08',
    'Collect the department acknowledgements for the drill',
    'Drill report and signed department acknowledgement list',
  ],
  [
    'Verify streaming service incident times',
    'digital',
    'Audit',
    'progress',
    '2026-07-20',
    'Reconcile incident times from monitoring and support logs',
    'Comparison of monitoring timestamps and incident tickets',
  ],
  [
    'Confirm the regional listener panel dates',
    'research',
    'Board',
    'deferred',
    '2026-08-04',
    'Book the follow-up listener panels',
    'Approved fieldwork schedule and facilitator assignments',
  ],
  [
    'Publish the shift handover checklist',
    'studio',
    'People',
    'closed',
    '2026-07-01',
    'Brief the duty teams on the revised handover',
    'Dated briefing attendance and completed handover sample',
  ],
  [
    'Reconcile outside production deposits',
    'finance',
    'Finance',
    'chronic',
    '2026-07-04',
    'Clear the outstanding deposit references',
    'Deposit reconciliation signed by the finance reviewer',
  ],
  [
    'Update the newsroom incident escalation list',
    'secretariat',
    'Board',
    'open',
    '2026-07-27',
    'Confirm the escalation contacts for each duty period',
    'Duty roster and verified escalation contact list',
  ],
  [
    'Review overtime exceptions for live events',
    'hr',
    'People',
    'awaiting',
    '2026-07-05',
    'Check approvals against the live-event roster',
    'Roster comparison and approval summary',
  ],
  [
    'Review access to the archive edit suite',
    'digital',
    'Audit',
    'pending',
    '2026-07-10',
    'Match active edit-suite permissions to current assignments',
    'Redacted access review signed by the service owner',
  ],
  [
    'Agree the quarterly outreach schedule',
    'outreach',
    'Board',
    'progress',
    '2026-07-23',
    'Confirm venue availability with community partners',
    'Venue confirmations for the scheduled visits',
  ],
  [
    'Verify workshop attendance records',
    'hr',
    'People',
    'closed',
    '2026-06-26',
    'Compare signed attendance with the workshop timetable',
    'Reconciled attendance record with facilitator signature',
  ],
  [
    'Assess the production vehicle repair estimates',
    'finance',
    'Finance',
    'open',
    '2026-07-22',
    'Compare quotations with the approved repair scope',
    'Cost comparison endorsed by the fleet coordinator',
  ],
  [
    'Confirm field recorder inventory',
    'studio',
    'Audit',
    'returned',
    '2026-07-07',
    'Trace recorders held by field production teams',
    'Inventory signed against serial numbers and assigned teams',
  ],
  [
    'Retest the backup of the captioning library',
    'digital',
    'Board',
    'pending',
    '2026-07-15',
    'Restore a sample of caption files from backup',
    'Recovery test record with independent playback check',
  ],
  [
    'Update the broadcast apprenticeship plan',
    'hr',
    'People',
    'open',
    '2026-07-29',
    'Agree rotation dates with programme heads',
    'Approved rotations with named supervisors',
  ],
  [
    'Reconcile the contribution lines budget',
    'finance',
    'Finance',
    'closed',
    '2026-06-30',
    'Match leased lines to service charges',
    'Budget reconciliation with contract references',
  ],
  [
    'Confirm language accessibility checks',
    'research',
    'Board',
    'progress',
    '2026-07-14',
    'Document the language accessibility review',
    'Review checklist with programme references',
  ],
  [
    'Resolve the records disposal backlog',
    'secretariat',
    'Audit',
    'chronic',
    '2026-07-01',
    'Identify disposal batches awaiting authority',
    'Disposal batch list with authority references',
  ],
  [
    'Approve contributor safety briefings',
    'outreach',
    'People',
    'awaiting',
    '2026-07-06',
    'Check completion of field safety briefings',
    'Signed briefing sheets and exception notes',
  ],
  [
    'Review remote interview platform costs',
    'digital',
    'Finance',
    'deferred',
    '2026-08-07',
    'Compare the service tiers with active use',
    'Usage report with a costed recommendation',
  ],
  [
    'Test inter-studio audio routing',
    'studio',
    'Board',
    'closed',
    '2026-07-03',
    'Verify the primary and fallback audio routes',
    'Signed results for each tested route',
  ],
  [
    'Reconcile the quarterly survey sample',
    'research',
    'Audit',
    'returned',
    '2026-07-14',
    'Document the sample exclusions and their rationale',
    'Sampling register with signed exclusion notes',
  ],
  [
    'Confirm regional follow-up meetings',
    'outreach',
    'Board',
    'open',
    '2026-07-31',
    'Agree follow-up dates with each regional office',
    'Confirmed meeting dates and regional representatives',
  ],
]

const audience: Record<Body, Matter['audience']> = {
  Board: 'Board only',
  Audit: 'Audit & Risk Committee',
  Finance: 'Finance Committee',
  People: 'People Committee',
}
const meetings: Record<Body, string> = {
  Board: 'Board operations review',
  Audit: 'Audit & Risk Committee',
  Finance: 'Finance Committee',
  People: 'People Committee',
}

export function additionalExamples(): Matter[] {
  return briefings.map(
    ([title, owner, body, stage, due, action, means], index) => {
      const id = 'MA-' + String(index + 4).padStart(3, '0')
      const minute =
        'Minute ' +
        String(4 + Math.floor(index / 4)) +
        '.' +
        String((index % 4) + 1)
      const date = stage === 'chronic' ? '2026-05-21' : '2026-06-15'
      const item: BoardAction = {
        id: id + '-1',
        title: action,
        owner,
        due,
        originalDue: due,
        means,
        contributors: '',
        dependency: '',
        status: 'Open',
        version: 1,
        schedule: 1,
        history: [],
      }
      const matter: Matter = {
        id,
        title,
        origin: body === 'Board' ? 'Board' : 'Committee',
        audience: audience[body],
        meeting: meetings[body],
        minute,
        date,
        resolution:
          action +
          ' and submit the outcome to the ' +
          (body === 'Board' ? 'Board' : 'committee') +
          '.',
        expectation: means + ' is available for independent review.',
        risk:
          stage === 'chronic' || stage === 'returned'
            ? 'High'
            : index % 3 === 0
              ? 'Low'
              : 'Medium',
        priority:
          stage === 'chronic'
            ? 'Urgent'
            : index % 4 === 0
              ? 'Routine'
              : 'Important',
        indicator: '',
        linked: '',
        status: 'Open',
        actions: [item],
        history: [
          {
            date,
            by: 'secretary',
            event: 'Recorded',
            note: minute + ' recorded at ' + meetings[body] + '.',
          },
        ],
      }
      function note(
        day: string,
        event: string,
        by: string,
        text: string,
        evidence?: string,
      ) {
        item.history.push({
          date: day,
          event,
          by,
          note: text,
          ...(evidence ? { evidence } : {}),
        })
        item.version++
      }
      if (stage === 'chronic') {
        for (const [day, reason] of [
          ['2026-06-04', 'Source records were outstanding.'],
          [
            '2026-06-18',
            'The owner reported that reconciliation was still in progress.',
          ],
          [
            '2026-07-02',
            'The committee requested the signed schedule at its next sitting.',
          ],
        ])
          matter.history.push({
            date: day,
            by: 'chair',
            event: 'Carried forward',
            note: reason,
          })
      }
      if (stage !== 'open') {
        note(
          '2026-06-19',
          'Management update',
          owner,
          'The team has started the assigned work and requested the source records.',
        )
        item.status = 'In progress'
      }
      if (stage === 'deferred') {
        item.originalDue = '2026-07-07'
        item.history.push({
          date: '2026-07-02',
          event: 'Deferral approved',
          by: 'chair',
          note: 'The supporting service moved its scheduled review. The revised deadline was accepted.',
          previousDue: item.originalDue,
          revisedDue: due,
        })
        item.version++
        item.schedule++
      }
      if (['awaiting', 'closed', 'returned', 'pending'].includes(stage)) {
        note(
          '2026-06-23',
          'Proof submitted',
          owner,
          'Submitted the supporting record for independent review.',
          id + '/evidence-01 · ' + means,
        )
        item.status = 'Pending verification'
        item.schedule++
      }
      if (stage === 'returned') {
        note(
          '2026-06-25',
          'Returned',
          'reviewer',
          'The review copy lacks the required signature. Obtain the signed record and resubmit.',
        )
        item.status = 'In progress'
        item.schedule++
      }
      if (stage === 'closed' || stage === 'awaiting') {
        note(
          '2026-06-25',
          'Verified',
          'reviewer',
          'The source record meets the means of verification recorded in the minute.',
        )
        item.status = 'Closed'
        item.schedule++
        matter.status = 'Awaiting closure'
        matter.history.push({
          date: '2026-06-25',
          by: 'reviewer',
          event: 'Verification complete',
          note: 'Independent verification complete. Chair decision required.',
        })
      }
      if (stage === 'closed') {
        matter.status = 'Closed'
        matter.history.push({
          date: '2026-07-02',
          by: 'chair',
          event: 'Resolution closed',
          note: 'The evidence meets the recorded expectation. Closure approved.',
        })
      }
      return matter
    },
  )
}
