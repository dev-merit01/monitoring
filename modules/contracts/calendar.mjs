export const harareDay = (date = new Date()) =>
  new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Harare",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);

export function deadlines(year, q, holidays = []) {
  const date = new Date(Date.UTC(year, 3 * q, 0)),
    days = [];
  while (days.length < 15) {
    date.setUTCDate(date.getUTCDate() + 1);
    const iso = date.toISOString().slice(0, 10);
    if (
      date.getUTCDay() !== 0 &&
      date.getUTCDay() !== 6 &&
      !holidays.includes(iso)
    )
      days.push(iso);
  }
  return { submission: days[9], verification: days[14] };
}

export function departmentOwns(dept, owner) {
  const aliases = {
    HR: ["Human Resources & Administration"],
    Finance: ["Finance & Investments"],
    Digital: [
      "Content & Channel Services (Digital Platforms)",
      "Content & Channel Services (Digital)",
    ],
    Studio: ["Content & Channel Services (TV Productions)"],
    Secretariat: ["Board Secretariat"],
    "News and Current Affairs": ["News & Current Affairs"],
  };
  // Unconfirmed source ownership is resolved by M&E before delegating submission.
  return [dept, ...(aliases[dept] ?? [])].includes(owner);
}
export async function dailyReminders(
  db,
  roster,
  governance,
  holidays,
  date = new Date(),
) {
  const today = harareDay(date),
    cycle = await db
      .prepare("SELECT * FROM contract_cycle WHERE year=?")
      .bind(Number(today.slice(0, 4)))
      .first();
  // January also closes the preceding Q4.
  const prior =
    today.slice(5, 7) === "01"
      ? await db
          .prepare("SELECT * FROM contract_cycle WHERE year=?")
          .bind(Number(today.slice(0, 4)) - 1)
          .first()
      : null;
  for (const c of [cycle, prior].filter(Boolean)) {
    const quarter = c.reporting_quarter,
      due = deadlines(c.year, quarter, holidays);
    if (today < due.submission) continue;
    const { results } = await db
      .prepare(
        "SELECT i.code,i.owner,r.actual,r.verification,p.quarters FROM indicator i JOIN indicator_plan p USING(code) LEFT JOIN indicator_return r ON r.code=i.code AND r.year=p.year AND r.quarter=? WHERE p.year=?",
      )
      .bind(quarter, c.year)
      .all();
    const commands = [];
    for (const r of results) {
      if (JSON.parse(r.quarters)[quarter - 1] === null) continue;
      const kind =
        r.actual === null || r.verification === "Returned"
          ? "submission"
          : "verification";
      if (r.verification === "Verified" || today < due[kind]) continue;
      const active = Object.values(roster).filter(
        (p) =>
          !governance.staff.some((s) => s.id === p.id && s.active === false),
      );
      const owners =
        kind === "submission"
          ? active.filter((p) => departmentOwns(p.dept, r.owner))
          : active.filter((p) => p.id === "reviewer");
      for (const p of owners.length
        ? owners
        : active.filter((p) => p.id === "manager")) {
        commands.push(
          db
            .prepare(
              "INSERT OR IGNORE INTO contract_reminder VALUES(?,?,?,?,?,?,?)",
            )
            .bind(r.code, c.year, quarter, p.id, kind, today, due[kind]),
        );
      }
    }
    for (let i = 0; i < commands.length; i += 50)
      await db.batch(commands.slice(i, i + 50));
  }
}
