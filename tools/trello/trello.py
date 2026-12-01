"""Small Trello helper for the SmartSpend board.

Credentials are read from a personal file in the user's home folder, never from the repo:
    %USERPROFILE%\\trello-smartspend.env   (or .trello-smartspend.env)
containing:
    TRELLO_KEY=...
    TRELLO_TOKEN=...

Requests are sent with the system `curl` (Python's SSL store fails on some Windows machines).
The token is never printed.

Usage:
    python tools/trello/trello.py board                      # lists and open cards
    python tools/trello/trello.py card S1-03                 # one card: description, checklist, members
    python tools/trello/trello.py move S1-03 "In Progress"   # move a card to a list
    python tools/trello/trello.py assign S1-03 <username>    # add a board member to a card
    python tools/trello/trello.py comment S1-03 "PR: https://github.com/..."
    python tools/trello/trello.py check S1-03 "Automated tests"   # tick checklist items containing text
"""
import json
import os
import re
import subprocess
import sys

BOARD = "L1VKJguv"
API = "https://api.trello.com/1"


def load_credentials():
    home = os.environ.get("USERPROFILE") or os.path.expanduser("~")
    for name in ("trello-smartspend.env", ".trello-smartspend.env"):
        path = os.path.join(home, name)
        if os.path.exists(path):
            text = open(path, encoding="utf-8-sig").read()
            key = re.search(r"TRELLO_KEY\s*=\s*(.*)", text)
            token = re.search(r"TRELLO_TOKEN\s*=\s*(.*)", text)
            if key and token:
                clean = lambda m: re.sub(r"[^A-Za-z0-9]", "", m.group(1))
                return clean(key), clean(token)
    sys.exit("Trello credentials not found. Create %USERPROFILE%\\trello-smartspend.env "
             "with TRELLO_KEY and TRELLO_TOKEN (see CLAUDE.md, section Trello).")


KEY, TOKEN = load_credentials()


def api(method, path, **params):
    params.update(key=KEY, token=TOKEN)
    cmd = ["curl", "-sS", "--fail-with-body", "-X", method, API + path]
    if method == "GET":
        cmd.append("-G")
    for k, v in params.items():
        cmd += ["--data-urlencode", f"{k}={v}"]
    result = subprocess.run(cmd, capture_output=True)
    out = result.stdout.decode("utf-8", "replace")
    if result.returncode != 0:
        sys.exit(f"Trello API error on {method} {path}: {out[:300]}")
    return json.loads(out or "{}")


def board():
    return api("GET", f"/boards/{BOARD}", lists="open", labels="all", members="all",
               member_fields="fullName,username", fields="name")


def find_card(prefix):
    cards = api("GET", f"/boards/{BOARD}/cards/open", fields="name,idList,desc,idMembers")
    matches = [c for c in cards if c["name"].lower().startswith(prefix.lower())]
    if len(matches) != 1:
        sys.exit(f"Expected exactly one open card starting with '{prefix}', found {len(matches)}: "
                 + "; ".join(c["name"] for c in matches))
    return matches[0]


def cmd_board():
    b = board()
    cards = api("GET", f"/boards/{BOARD}/cards/open", fields="name,idList,idMembers")
    members = {m["id"]: m["username"] for m in b["members"]}
    for lst in b["lists"]:
        in_list = [c for c in cards if c["idList"] == lst["id"]]
        print(f"## {lst['name']} ({len(in_list)})")
        for c in in_list:
            who = ", ".join(members.get(m, "?") for m in c["idMembers"])
            print(f"  - {c['name']}" + (f"  [{who}]" if who else ""))


def cmd_card(prefix):
    c = find_card(prefix)
    b = board()
    lists = {l["id"]: l["name"] for l in b["lists"]}
    members = {m["id"]: m["username"] for m in b["members"]}
    print(c["name"])
    print("List:", lists.get(c["idList"], "?"))
    print("Members:", ", ".join(members.get(m, "?") for m in c["idMembers"]) or "-")
    print()
    print(c["desc"])
    for cl in api("GET", f"/cards/{c['id']}/checklists"):
        print(f"\n{cl['name']}:")
        for item in cl["checkItems"]:
            print(f"  [{'x' if item['state'] == 'complete' else ' '}] {item['name']}")


def cmd_move(prefix, list_name):
    c = find_card(prefix)
    lists = {l["name"].lower(): l for l in board()["lists"]}
    target = lists.get(list_name.lower())
    if not target:
        sys.exit(f"No list named '{list_name}'. Lists: " + ", ".join(l["name"] for l in lists.values()))
    api("PUT", f"/cards/{c['id']}", idList=target["id"], pos="bottom")
    print(f"Moved '{c['name']}' to '{target['name']}'")


def cmd_assign(prefix, username):
    c = find_card(prefix)
    member = next((m for m in board()["members"] if m["username"].lower() == username.lower()), None)
    if not member:
        sys.exit(f"No board member with username '{username}'")
    if member["id"] not in c["idMembers"]:
        api("POST", f"/cards/{c['id']}/idMembers", value=member["id"])
    print(f"Assigned {member['fullName']} to '{c['name']}'")


def cmd_comment(prefix, text):
    c = find_card(prefix)
    api("POST", f"/cards/{c['id']}/actions/comments", text=text)
    print(f"Commented on '{c['name']}'")


def cmd_check(prefix, text):
    c = find_card(prefix)
    ticked = 0
    for cl in api("GET", f"/cards/{c['id']}/checklists"):
        for item in cl["checkItems"]:
            if text.lower() in item["name"].lower() and item["state"] != "complete":
                api("PUT", f"/cards/{c['id']}/checkItem/{item['id']}", state="complete")
                print(f"Ticked: {item['name']}")
                ticked += 1
    if not ticked:
        print("No unticked checklist item matched.")


COMMANDS = {"board": (cmd_board, 0), "card": (cmd_card, 1), "move": (cmd_move, 2),
            "assign": (cmd_assign, 2), "comment": (cmd_comment, 2), "check": (cmd_check, 2)}

if __name__ == "__main__":
    if len(sys.argv) < 2 or sys.argv[1] not in COMMANDS:
        sys.exit(__doc__)
    func, nargs = COMMANDS[sys.argv[1]]
    args = sys.argv[2:]
    if len(args) != nargs:
        sys.exit(__doc__)
    func(*args)
