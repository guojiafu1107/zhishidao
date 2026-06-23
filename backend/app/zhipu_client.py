import json
import time
from typing import List, Dict, Optional
from zhipuai import ZhipuAI
from app.config import ZHIPU_API_KEY


class ZhipuClient:
    def __init__(self, api_key: str = None):
        self.api_key = api_key or ZHIPU_API_KEY
        if self.api_key:
            self.client = ZhipuAI(api_key=self.api_key)
        else:
            self.client = None

    def _ensure_client(self):
        if self.client is None:
            self.client = ZhipuAI(api_key=self.api_key)

    def chat(
        self,
        messages: List[Dict],
        model: str = "glm-4-flash",
        temperature: float = 0.7,
        max_tokens: int = 2048,
        retries: int = 3
    ) -> str:
        self._ensure_client()
        for attempt in range(retries):
            try:
                response = self.client.chat.completions.create(
                    model=model,
                    messages=messages,
                    temperature=temperature,
                    max_tokens=max_tokens,
                )
                return response.choices[0].message.content
            except Exception as e:
                if attempt == retries - 1:
                    raise e
                time.sleep(2 ** attempt)
        return ""

    def chat_with_json_output(
        self,
        messages: List[Dict],
        model: str = "glm-4-flash",
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ) -> Optional[Dict]:
        text = self.chat(messages, model, temperature, max_tokens)
        try:
            text = text.strip()
            if text.startswith("```json"):
                text = text[7:]
            if text.startswith("```"):
                text = text[3:]
            if text.endswith("```"):
                text = text[:-3]
            return json.loads(text.strip())
        except json.JSONDecodeError:
            return None

    def embedding(self, texts: List[str], model: str = "embedding-2") -> List[List[float]]:
        self._ensure_client()
        try:
            response = self.client.embeddings.create(
                model=model,
                input=texts,
            )
            return [item.embedding for item in response.data]
        except Exception:
            return []

    def chat_vision(
        self,
        messages: List[Dict],
        model: str = "glm-4v-flash",
        max_tokens: int = 1024,
    ) -> str:
        self._ensure_client()
        try:
            response = self.client.chat.completions.create(
                model=model,
                messages=messages,
                max_tokens=max_tokens,
            )
            return response.choices[0].message.content
        except Exception as e:
            raise e


zhipu_client = ZhipuClient()
