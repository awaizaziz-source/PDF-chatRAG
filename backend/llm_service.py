import os
import random
from dotenv import load_dotenv

# Load .env from project root (parent of backend/)
load_dotenv(os.path.join(os.path.dirname(os.path.dirname(__file__)), ".env"))


class LLMService:
    def __init__(self):
        self.api_key = os.environ.get("GEMINI_API_KEY", "").strip()
        self.client = None
        self.use_mock = True

        if self.api_key:
            try:
                from google import genai
                self.client = genai.Client(api_key=self.api_key)
                self.use_mock = False
                print("[OK] Gemini client initialized successfully.")
            except Exception as e:
                print(f"[WARN] Gemini init failed: {e}. Falling back to Mock mode.")
                self.use_mock = True
        else:
            print("[INFO] No GEMINI_API_KEY found. Running in offline Mock mode.")

    # ------------------------------------------------------------------ #
    #  EMBEDDINGS                                                          #
    # ------------------------------------------------------------------ #
    def get_embedding(self, text: str) -> list:
        """
        Returns a 768-dim embedding vector for the given text.
        Falls back to a deterministic pseudo-random vector in Mock mode.
        """
        if self.use_mock:
            return self._mock_embedding(text)

        try:
            from google.genai import types as gtypes
            response = self.client.models.embed_content(
                model="models/text-embedding-004",
                contents=text,
            )
            # SDK 1.x shape: response.embeddings[0].values
            return list(response.embeddings[0].values)
        except Exception as e:
            print(f"[WARN] Embedding error: {e}. Using mock embedding.")
            return self._mock_embedding(text)

    def _mock_embedding(self, text: str) -> list:
        """Deterministic 768-dim mock vector (same text → same vector)."""
        seed = sum(ord(c) for c in text) % 10_000
        rng = random.Random(seed)
        return [rng.gauss(0, 0.1) for _ in range(768)]

    # ------------------------------------------------------------------ #
    #  GENERATION                                                          #
    # ------------------------------------------------------------------ #
    def generate_answer(self, prompt: str, system_instruction: str = None) -> str:
        """
        Calls Gemini to generate an answer.
        Returns a mock explanation when offline.
        """
        if self.use_mock:
            return (
                "⚠️ **Offline / Mock Mode** — `GEMINI_API_KEY` is not set in `.env`.\n\n"
                "In a live deployment, Gemini would receive the following prompt and "
                "produce a grounded answer from the retrieved PDF context shown in the "
                "**RAG Inspector** panel on the right.\n\n"
                f"**System Instruction:** _{system_instruction}_\n\n"
                "Add your key to `.env`, restart the server, and real answers will appear here."
            )

        try:
            from google import genai
            from google.genai import types as gtypes

            cfg = None
            if system_instruction:
                cfg = gtypes.GenerateContentConfig(
                    system_instruction=system_instruction
                )

            response = self.client.models.generate_content(
                model="gemini-1.5-flash",
                contents=prompt,
                config=cfg,
            )
            return response.text
        except Exception as e:
            return f"❌ Gemini generation error: {e}"

    # ------------------------------------------------------------------ #
    #  STATUS                                                              #
    # ------------------------------------------------------------------ #
    def check_status(self) -> dict:
        return {
            "mode": "Gemini (Online)" if not self.use_mock else "Mock (Offline)",
            "api_key_configured": bool(self.api_key),
        }
