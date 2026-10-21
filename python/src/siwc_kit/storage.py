"""OS keyring holds the encryption key; the Node store holds encrypted sessions."""
import hashlib
from pathlib import Path
from typing import Protocol

import keyring
from cryptography.fernet import Fernet
from filelock import FileLock


class CredentialEncryption(Protocol):
    id: str
    def is_available(self) -> bool: ...
    def encrypt(self, plaintext: str) -> bytes: ...
    def decrypt(self, ciphertext: bytes) -> str: ...


class OSKeyringEncryption:
    """Refuses plaintext, null and third-party file backends. No key in env/files."""

    _ALLOWED = {
        "keyring.backends.macOS", "keyring.backends.Windows",
        "keyring.backends.SecretService", "keyring.backends.kwallet",
    }
    id = "python-keyring-fernet-v1"

    def __init__(self, app_id: str, storage_dir: Path):
        self._directory = storage_dir
        self._service = f"siwc-kit:{app_id}"
        self._account = hashlib.sha256(str(storage_dir).encode()).hexdigest()

    def _backend(self):
        backend = keyring.get_keyring()
        candidates = getattr(backend, "backends", [backend])
        for candidate in candidates:
            if type(candidate).__module__ in self._ALLOWED and candidate.priority > 0:
                return candidate
        raise RuntimeError("A supported OS keyring is unavailable.")

    def is_available(self) -> bool:
        try:
            self._backend()
            return True
        except Exception:
            return False

    def _cipher(self, *, create: bool) -> Fernet:
        self._directory.mkdir(parents=True, exist_ok=True, mode=0o700)
        self._directory.chmod(0o700)
        lock = self._directory / ".python-keyring.lock"
        if lock.is_symlink():
            raise RuntimeError("Credential lock cannot be a symlink.")
        with FileLock(str(lock), timeout=15):
            backend = self._backend()
            saved = backend.get_password(self._service, self._account)
            if saved is None:
                if not create:
                    raise RuntimeError("The credential encryption key is missing; preserve existing credentials.")
                saved = Fernet.generate_key().decode("ascii")
                backend.set_password(self._service, self._account, saved)
            return Fernet(saved.encode("ascii"))

    def encrypt(self, plaintext: str) -> bytes:
        return self._cipher(create=True).encrypt(plaintext.encode("utf8"))

    def decrypt(self, ciphertext: bytes) -> str:
        return self._cipher(create=False).decrypt(ciphertext).decode("utf8")
