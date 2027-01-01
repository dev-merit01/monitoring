"""Departmental command handler for the authenticated application.

The gateway supplies a validated command, the session identity and the current
records under the tenant's revision lock. Return a single record to persist.
"""

from datetime import datetime, timezone
import json
import sys


class InvalidTransition(ValueError):
    pass


def require(condition, message):
    if not condition:
        raise InvalidTransition(message)


def authorize(condition):
    if not condition:
        raise PermissionError("This role does not have permission for that action.")


def board_report(requests, period, actor, date, number):
    rows, outstanding = [], []
    for item in requests:
        if item["period"] != period:
            continue
        if item["status"] == "Verified":
            last = item["attempts"][-1]
            require(last["review"]["accept"], "Verified evidence is missing.")
            rows.append({
                "id": item["id"], "department": item["department"], "title": item["title"],
                "results": last["results"], "evidence": last["evidence"],
                "reviewer": last["review"]["by"], "note": last["review"]["note"],
            })
        else:
            outstanding.append({k: item[k] for k in ("department", "title", "status", "due")})
            outstanding[-1]["owner"] = item.get("owner")
    require(rows, "Verify at least one result for this period first.")
    return dict(id=f"BR-{number}", period=period, by=actor, date=date,
                rows=rows, outstanding=outstanding)


def execute(payload):
    command = payload["command"]
    actor = payload["actor"]
    date = payload["date"]
    op = command["op"]
    audit_time = {"timestamp": datetime.now(timezone.utc).isoformat()} if command.get("fromQueue") else {}
    me = actor in ("manager", "reviewer", "admin")
    if op == "templates":
        authorize(actor == "manager")
        return {"templates": command["templates"]}
    if op == "request":
        authorize(actor == "manager")
        require(command["due"] >= date, "Choose a deadline on or after the workspace date.")
        fields = {k: command[k] for k in ("department", "title", "instructions", "period", "due")}
        return dict(fields, id=f"RET-{payload['number']}", by=actor, date=date,
                    owner=payload["owner"], status="Requested", attempts=[])
    if op == "report":
        authorize(me)
        return board_report(payload["requests"], command["period"], actor, date, payload["number"])

    item = payload["item"]
    authorize(item is not None)
    if op == "followUp":
        authorize(actor == "manager")
        require(item["status"] != "Verified", "This update has already been verified.")
        item.setdefault("followUps", []).append(dict(by=actor, date=date, note=command["note"], **audit_time))
    elif op == "decideEscalation":
        current = (item.get("escalations") or [None])[-1]
        authorize(current and item["status"] != "Verified" and current["recipient"] == actor and not current.get("decision"))
        current["decision"] = dict(by=actor, date=date, note=command["note"])
    elif op == "escalate":
        authorize(command["recipient"] in payload["contacts"])
        require(item["status"] != "Verified", "This request is complete.")
        item.setdefault("escalations", []).append(dict(recipient=command["recipient"], by=actor, date=date, note=command["note"], **audit_time))
    elif op in ("delegate", "submit"):
        tasks = [a for a in item.get("assignments", []) if a["round"] == len(item["attempts"])]
        if op == "delegate":
            assignee = command["assignee"]
            authorize(actor == payload["owner"] and assignee in payload["delegates"])
            require(item["status"] in ("Requested", "Returned"), "This request is no longer open for delegation.")
            require(date <= command["due"] <= max(item["due"], date), "Choose an internal deadline within the remaining response period.")
            require(all(a["assignee"] != assignee for a in tasks), "This person already has a task for this response.")
            item.setdefault("assignments", []).append(dict(assignee=assignee, by=actor, date=date, due=command["due"],
                instructions=command["instructions"], round=len(item["attempts"])))
            return item
        task = next((a for a in tasks if a["assignee"] == actor and "reply" not in a), None)
        authorize(item["status"] in ("Requested", "Returned") and (task or (not tasks and actor == payload["owner"])))
        results, evidence = command["results"], command["evidence"]
        if task:
            task["reply"] = dict(results=results, evidence=evidence, date=date)
            if any("reply" not in a for a in tasks):
                return item
            if len(tasks) > 1:
                def combined(field):
                    return "\n".join(payload["delegates"][a["assignee"]] + " · " + a["reply"][field] for a in tasks)
                results, evidence = combined("results"), combined("evidence")
        item["attempts"].append(dict(results=results, evidence=evidence, by=actor, date=date))
        item["status"] = "Manager review" if task else "Submitted"
    elif op == "review" and payload["managerDepartment"]:
        authorize(payload["managerDepartment"] == item["department"] and item["status"] == "Manager review")
        require(item["status"] == "Manager review" and item["attempts"],
                "Select a submission awaiting manager review.")
        last = item["attempts"][-1]
        authorize(not payload["sameSubmitter"])
        require("managerReview" not in last, "This submission already has a manager review.")
        last["managerReview"] = dict(by=actor, date=date, accept=command["accept"], note=command["note"], **audit_time)
        item["status"] = "Submitted" if command["accept"] else "Returned"
    elif op == "review":
        authorize(me)
        require(item["status"] == "Submitted" and item["attempts"],
                "Select a submission waiting for verification.")
        last = item["attempts"][-1]
        authorize(not payload["sameSubmitter"])
        require("review" not in last, "This submission already has a review.")
        last["review"] = dict(by=actor, date=date, accept=command["accept"], note=command["note"], **audit_time)
        item["status"] = "Verified" if command["accept"] else "Returned"
    else:
        raise InvalidTransition("Unknown departmental operation.")
    return item


if __name__ == "__main__":
    try:
        result = {"record": execute(json.load(sys.stdin))}
    except PermissionError as exc:
        result = {"denied": str(exc)}
    except InvalidTransition as exc:
        result = {"invalid": str(exc)}
    json.dump(result, sys.stdout, ensure_ascii=True)

