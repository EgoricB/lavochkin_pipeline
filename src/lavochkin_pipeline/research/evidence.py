"""Traceable evidence objects; not a validator of historical truth."""

from dataclasses import dataclass
import hashlib
import json


def digest(text: str) -> str:
    return hashlib.sha256(text.encode("utf-8")).hexdigest()


def identifier(kind: str, fields: dict) -> str:
    data = json.dumps(
        fields, ensure_ascii=False, sort_keys=True, separators=(",", ":")
    )
    return kind + ":" + digest(data)


@dataclass(frozen=True)
class SourceText:
    ntrs_id: str
    record_sha256: str
    text: str

    def __post_init__(self):
        if not isinstance(self.ntrs_id, str) or not self.ntrs_id.strip():
            raise ValueError("NTRS identifier is required")
        if self.ntrs_id != self.ntrs_id.strip():
            raise ValueError("NTRS identifier must not contain edge whitespace")
        value = self.record_sha256
        if (
            not isinstance(value, str)
            or len(value) != 64
            or any(c not in "0123456789abcdef" for c in value)
        ):
            raise ValueError("Expected lowercase SHA-256")
        if not isinstance(self.text, str):
            raise ValueError("Expected text")

    @property
    def text_sha256(self) -> str:
        return digest(self.text)

    @property
    def id(self) -> str:
        return identifier("source-v1", {
            "ntrs_id": self.ntrs_id,
            "record_sha256": self.record_sha256,
            "text_sha256": self.text_sha256,
        })


@dataclass(frozen=True)
class Fragment:
    source_id: str
    start: int
    end: int
    quote: str

    @classmethod
    def select(cls, source: SourceText, start: int, end: int):
        if type(start) is not int or type(end) is not int:
            raise ValueError("Offsets must be integers")
        fragment = cls(source.id, start, end, source.text[start:end])
        fragment.validate(source)
        return fragment

    def validate(self, source: SourceText) -> None:
        if self.source_id != source.id:
            raise ValueError("Source version mismatch")
        if type(self.start) is not int or type(self.end) is not int:
            raise ValueError("Offsets must be integers")
        if not 0 <= self.start < self.end <= len(source.text):
            raise ValueError("Invalid character range")
        if self.quote != source.text[self.start:self.end]:
            raise ValueError("Quote does not match source")
        if not self.quote.strip():
            raise ValueError("Empty evidence")

    @property
    def id(self) -> str:
        return identifier("fragment-v1", {
            "source_id": self.source_id,
            "start": self.start,
            "end": self.end,
            "quote": self.quote,
        })


@dataclass(frozen=True)
class AttributedClaim:
    statement: str
    fragment_id: str
    attribution: str
    method: str

    def __post_init__(self):
        fields = (
            self.statement, self.fragment_id, self.attribution, self.method
        )
        if any(not isinstance(v, str) or not v.strip() for v in fields):
            raise ValueError("Claim fields must be nonempty strings")

    def validate(self, fragment: Fragment, source: SourceText) -> None:
        fragment.validate(source)
        if self.fragment_id != fragment.id:
            raise ValueError("Evidence fragment mismatch")

    @property
    def id(self) -> str:
        return identifier("claim-v1", {
            "statement": self.statement,
            "fragment_id": self.fragment_id,
            "attribution": self.attribution,
            "method": self.method,
        })
