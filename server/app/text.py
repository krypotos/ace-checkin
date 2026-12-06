"""Text helpers"""
import unicodedata


def normalize_for_search(text: str) -> str:
    """
    Normalize text for accent- and case-insensitive search.

    Strips diacritics (e.g. Greek tonos: "Γιώργος" -> "γιωργος") and casefolds,
    which also maps final sigma "ς" to "σ".
    """
    decomposed = unicodedata.normalize("NFD", text)
    stripped = "".join(c for c in decomposed if not unicodedata.combining(c))
    return " ".join(stripped.casefold().split())
