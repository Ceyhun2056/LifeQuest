"""Validate text that will be persisted to PostgreSQL."""


def reject_null_characters(value):
    # PostgreSQL text columns cannot store a NUL byte.
    if isinstance(value, str) and "\x00" in value:
        raise ValueError("Text must not contain null characters.")
    return value
