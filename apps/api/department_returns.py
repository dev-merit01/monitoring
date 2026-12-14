"""Departmental command handler for the authenticated application.

The gateway supplies a validated command, the session identity and the current
records under the tenant's revision lock. Return a single record to persist.
"""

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
            outstanding.append({k: item[k] for k in ("department", "title", "status")})
    require(rows, "Verify at least one result for this period first.")
    return dict(id=f"BR-{number}", period=period, by=actor, date=date,
                rows=rows, outstanding=outstanding)


def execute(payload):
    command = payload["command"]
    actor = payload["actor"]
    date = payload["date"]
    op = command["op"]
    me = actor in ("manager", "reviewer")
    if op == "templates":
        authorize(actor == "manager")
        return {"templates": command["templates"]}
    if op == "request":
        authorize(actor == "manager")
        require(command["due"] >= date, "Choose a deadline on or after the workspace date.")
        fields = {k: command[k] for k in ("department", "title", "instructions", "period", "due")}
        return dict(fields, id=f"RET-{payload['number']}", by=actor, date=date,
                    status="Requested", attempts=[])
    if op == "report":
        authorize(me)
        return board_report(payload["requests"], command["period"], actor, date, payload["number"])

    item = payload["item"]
    authorize(item is not None)
    if op == "followUp":
        authorize(actor == "manager")
        require(item["status"] != "Verified", "This update has already been verified.")
        item.setdefault("followUps", []).append(dict(by=actor, date=date, note=command["note"]))
    elif op == "submit":
        authorize(payload["headDepartment"] == item["department"])
        require(item["status"] in ("Requested", "Returned"),
                "This request is no longer open for submission.")
        item["attempts"].append(dict(results=command["results"], evidence=command["evidence"],
                                     by=actor, date=date))
        item["status"] = "Manager review" if payload["technicalChief"] else "Submitted"
    elif op == "review" and payload["managerDepartment"]:
        authorize(payload["managerDepartment"] == item["department"])
        require(item["status"] == "Manager review" and item["attempts"],
                "Select a submission awaiting manager review.")
        last = item["attempts"][-1]
        authorize(not payload["sameSubmitter"])
        require("managerReview" not in last, "This submission already has a manager review.")
        last["managerReview"] = dict(by=actor, date=date, accept=command["accept"], note=command["note"])
        item["status"] = "Submitted" if command["accept"] else "Returned"
    elif op == "review":
        authorize(me)
        require(item["status"] == "Submitted" and item["attempts"],
                "Select a submission waiting for verification.")
        last = item["attempts"][-1]
        authorize(not payload["sameSubmitter"])
        require("review" not in last, "This submission already has a review.")
        last["review"] = dict(by=actor, date=date, accept=command["accept"], note=command["note"])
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
