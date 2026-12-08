---
name: vos-voice
description: List authorized V-Scheduler transcription models and V-Voice compute placements, and transcribe an audio file through V-Scheduler inside VOS.
---

Transcribe only when the user asks to transcribe audio. Use the current zcode
workspace file and do not upload it anywhere else. Authorized transcription models
and prepared local compute placements come from the current VOS account.

```sh
node /usr/local/lib/zcode/vos-skills/vos-voice/voice.mjs
node /usr/local/lib/zcode/vos-skills/vos-voice/voice.mjs recording.wav
node /usr/local/lib/zcode/vos-skills/vos-voice/voice.mjs recording.wav "<model-id>"
node /usr/local/lib/zcode/vos-skills/vos-voice/voice.mjs recording.wav "<deployment-id>" "<executor-id>" "<node-id>" "<model-id>"
```

With no model argument, use automatic model selection via V-Scheduler: prefer SenseVoice if available, or use the first authorized model. When the
user selects a compute node, pass its exact current IDs from the placement
list. The skill rejects results from a different placement. In the VOS
web interface, the model menu next to the composer microphone can select an authorized transcription model.
