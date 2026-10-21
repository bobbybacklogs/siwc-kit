import argparse
from pathlib import Path
import shutil
import subprocess


def main() -> None:
    parser = argparse.ArgumentParser(description="Set up the shared Node runtime for SIWC Python.")
    sub = parser.add_subparsers(dest="command", required=True)
    setup = sub.add_parser("setup-runtime", help="Install a trusted local SIWC Kit npm archive; requires Node/npm.")
    setup.add_argument("--kit", type=Path, required=True)
    setup.add_argument("--directory", type=Path, default=Path.home() / ".local/share/siwc-kit/runtime")
    args = parser.parse_args()
    archive = args.kit.expanduser().resolve()
    if not archive.is_file() or not archive.name.endswith(".tgz"):
        parser.error("--kit must point to a local SIWC Kit .tgz archive.")
    npm = shutil.which("npm")
    if not npm:
        parser.error("Node.js 22.12+ and npm are required.")
    directory = args.directory.expanduser().resolve()
    directory.mkdir(parents=True, exist_ok=True)
    subprocess.run([npm, "install", "--prefix", str(directory), "--ignore-scripts", "--omit=dev", "--no-audit", "--no-fund", str(archive)], check=True)
    runtime = directory / "node_modules/@cass/siwc-kit/bin/python-runtime.mjs"
    if not runtime.is_file():
        parser.error("The archive did not contain the SIWC Python runtime.")
    print(f"Runtime installed: {runtime}")


if __name__ == "__main__":
    main()
