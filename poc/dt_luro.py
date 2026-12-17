"""Resinite Luro • encrypted PS5 snapshots. GPL-3.0."""
import hashlib, json, shutil, sys, tempfile
from pathlib import Path
from poc.dt_console_manifest import library_root, load_console_manifest, safe_save_name
from poc.dt_storage import storage_groups

def digest(file):
    with file.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()

def folder(handle, account, title):
    return library_root(handle) / "Luro Backups" / load_console_manifest(handle)["consoleId"].upper() / account / title

def snapshot(handle, account, title, user, incoming, items):
    base = folder(handle, account, title)
    base.mkdir(parents=True, exist_ok=True)
    dest = Path(tempfile.mkdtemp(dir=base, prefix="save-"))
    hashes = {}
    for (file, name), item in zip(incoming, items, strict=True):
        if not safe_save_name(name) or digest(file) != item["sha256"]:
            raise ValueError("Download checksum failed. Keep your console save.")
        for kind in ("Original", "Working"):
            target = dest / kind / name
            target.parent.mkdir(exist_ok=True)
            shutil.copyfile(file, target)
            if digest(target) != item["sha256"]:
                raise ValueError("Backup verification failed. Keep your console save.")
        hashes[name] = item["sha256"]
    return dest, dict(console=load_console_manifest(handle)["consoleId"].upper(),
                      account=account, title=title, user=user, files=hashes)

def commit(snapshot_data):
    dest, receipt = snapshot_data
    (dest / "receipt.json").write_text(json.dumps(receipt, indent=2), encoding="utf8")
    temp = dest.parent / (dest.name + ".tmp")
    temp.write_text(dest.name, encoding="ascii")
    temp.replace(dest.parent / "latest")

def inventory(handle, key, user=None):
    group, = storage_groups(library_root(handle), [key])
    account, title = group["accountId"], group["titleId"]
    doc = load_console_manifest(handle)
    base = folder(handle, account, title)
    dest = base / (base / "latest").read_text(encoding="ascii")
    if dest.resolve().parent != base.resolve() or not dest.name.startswith("save-"):
        raise ValueError("Invalid receipt")
    receipt = json.loads((dest / "receipt.json").read_text(encoding="utf8"))
    owner = receipt["user"]
    if (user and user != owner) or doc["users"][owner]["accountId"] != account:
        raise ValueError("Wrong owner")
    original = receipt["files"]
    files = {name:digest(file) for file,name in group["files"]}
    if not files or files.keys() != original.keys() or receipt != dict(
            console=doc["consoleId"].upper(), account=account, title=title, user=owner, files=original):
        raise ValueError("Save identity or file list changed")
    for name, sha in original.items():
        source = dest / "Original" / name
        if not safe_save_name(name) or source.is_symlink() or digest(source) != sha:
            raise ValueError("Original damaged")
    return dict(**receipt, current=files, snapshot=dest.name)


def verify(handle, key, user):
    record = inventory(handle, key, user)
    if record["files"] != record["current"]:
        raise ValueError("Save changed")


if __name__ == "__main__":
    if sys.argv[1] == "inventory":
        print(json.dumps(inventory(*sys.argv[2:])))
    else:
        verify(*sys.argv[1:])
