# MEMORY.md

## Project Facts

- Project name: yixiu.
- This is a WeChat Mini Program using JavaScript, WXML, Less, and TDesign MiniProgram.
- Package scripts include `npm run lint`; `npm test` is a placeholder that exits with an error.
- Publish settings modal is duplicated in `pages/aihumanList` and `pages/mixVideoProduction`; keep behavior aligned when changing publish UX. Publish mode defaults to scheduled, with scheduled shown before immediate.
- Login page lives in `pages/login`; WeChat avatar authorization requires `open-type="chooseAvatar"` on a `button`, so make the full authorization row the button when the whole row should be tappable.
- Login primary flow should stay low-friction, but avatar and nickname must have at least one completed before login.
- Brand-facing Chinese copy should use `亿秀(喀理)系统`.
- Voice training is the `voice` branch of `pages/aihumanCreate`; it requires explicit consent to the native `pages/setting/voiceprintAgreement` page before submission.
- Voice training in `pages/aihumanCreate` includes a language selector and submits the selected code as `language` to `/api/ai-voice/train`; default is `zh-CN`.
- Music production lives in `pages/musicProduction`; it uses `/api/music/generate` for generation, `/api/music/generated` for the generated_music list, `/api/music/tasks/<task_id>` for refresh, `/api/music/voice/list` for selectable self-built AI music voices, and `/api/plan/user-plan` for `music_remaining`.
- `pages/musicProduction` should not display model selection or generated-parameter preview; keep the default model internal to the submit payload.
- `pages/musicProduction` top creation types should be a single four-item row. Do not show the AI lyrics helper, random style button, or decorative down-chevron section icons.
- `pages/musicProduction` should not show user-facing helper copy about API parameters or interface interaction details.
- Music generation mode mapping: one-line mode sends `customMode=false` with prompt only, max 500 chars; professional lyrics mode sends `customMode=true` and requires title/style plus prompt unless instrumental is true.
- Music generated list is separated into `pages/musicGenerated`; home AI music entry opens this list, and its add button opens `pages/musicProduction`. The production page is create-only and does not show the generated_music list.
- `pages/musicGenerated` cards short-tap into `pages/musicGenerated/detail` and long-press to audition or stop audio; do not show action buttons on list cards. Music generated API may return separate audition and final audio links; prefer preview/audition/listen/play/trial URLs for audition, keep final audio URL separately, and show failure reasons from fail/error/message/reason fields when status is failed. Download is only on the detail page as `open-type="contact"` with a music message card, because local mp3 cache/export/share is not reliable in WeChat Mini Programs; audition uses the remote audio URL directly and shows the WeChat audio error code/message when audition fails.
- Successful music detail responses may include multiple generated songs in fields such as `items`, `songs`, or `tracks`; show every generated song in `pages/musicGenerated/detail`, each with its own audition, download, and make-video actions.
- Failed music records in `pages/musicGenerated` retry by pre-filling `pages/musicProduction` through `music_production_prefill_draft`; do not directly resubmit generation from the list/detail page. Retry prefill uses backend-provided retry payload fields when present, otherwise rebuilds editable form fields from the original record. Music video creation from generated music does not enter the video production UI; call `POST /api/music/video/generate` directly with required `taskId` and per-song `audioId`; `audioId` comes from each generated item `musicid` first. Optional `author`, `domainName`, and `callBackUrl` are included only when present. Music detail silently fetches video status once with `GET /api/music/video/by-music/<music_id>` using `refresh=1`, optional `taskId`, `sourceTaskId`, and `team_phone`; only show the music-video block when a video detail exists, and hide the entire block for empty/error/no-result responses.
- `pages/musicGenerated/index` and `pages/musicGenerated/detail` use custom `t-navbar`; bind `go-back` explicitly and implement `navigateBack` fallback, otherwise the left arrow may not return to the previous page.
- `pages/mixVideoProduction` supports selecting generated AI music as background music for both mix and oral video creation via `pages/mixVideoSelect?type=music`; submit payload includes top-level `bgmusic: { url }` with the selected audio URL. Home AI asset workbench includes the music entry and omits package settings; My page AI asset workbench also includes the music entry.
- Music creation UX is split into three flows on `pages/musicProduction`: prompt-only description generation, lyrics-based song generation, and instrumental generation. Self-voice music uses AI music voice IDs from `/api/music/voice/list`; new AI music voices are created through `pages/musicVoiceCreate` using validate/create/task endpoints.
- `pages/musicVoiceCreate` self-built AI music voice flow accepts uploaded source audio or an audio URL selected from the voice-clone list, generates a validation phrase, records the user's reading in-page, uploads that recording, then submits it to `/api/music/voice/create`. Voice-clone source selection paginates `/api/ai-voice/list` until an empty page, dedupes locally, uses a custom searchable bottom sheet that displays names only, and must extract audio URLs from multiple top-level or nested fields such as `audio_url`, `voice_url`, `source_voice_url`, `audio_path`, `oss_url`, `full_path`, `related`, `result`, `file`, or `data`.
- After `pages/musicVoiceCreate` creates a validation phrase task, it auto-refreshes `/api/music/voice/validate/<task_id>` for 30 seconds, polling every 5 seconds; polling stops immediately when `validate_info` is returned, otherwise it times out and shows manual refresh.
- `pages/musicVoiceCreate` preloads subscription-message templates for `type=musicVoice`; when creating an AI music voice it requests notification authorization before submission, then shows a submitted-and-waiting message after the create task succeeds.
- Plan purchase cards in `pages/planPurchase` display four benefit types: digital human, voice, video, and music production; music benefits are parsed from `music_total`, `music_count`, `song_total`, `song_count`, or benefit text containing music/song keywords.
- The `pages/my` package usage card displays four benefit types: digital human, voice, video, and AI music. AI music remaining supports `music_remaining`, `music_count`, and `song_count`; total supports `music_total` and `song_total`.
- Instruction set `type` values are `文案创作`, `音乐创作`, `图片创作`, and `视频创作`; frontend normalizes aliases in `utils/instructionSetTypes.js` and carries the type from `pages/message` to `pages/videoChat` and production prefill.
- In `pages/videoChat`, `文案创作` keeps the original copywriting/video flow; `音乐创作` uses a song-making opening prompt, skips video quota checks, outputs `歌名/风格/歌词`, and opens `pages/musicProduction` with prefilled title, custom style, and lyrics.
- `pages/videoChat` production jumps must only prefill from fields parsed out of the current AI response; do not use the user's prompt, generated fallback title/topic/content, or message text as production prefill fallback.
- Shareable pages include `pages/message/index` for 创作助手, `pages/musicGenerated/index` for 我的音乐, `pages/musicGenerated/detail` for 我的音乐详情, and `pages/aihumanList/detail` for 我的视频详情; video list cards in `pages/aihumanList/index?type=video` open the standalone detail page.
- `pages/aihumanList/detail` standalone video detail must keep feature parity with the old `pages/aihumanList/index?type=video` inline detail actions for publish and team assignment, including publish settings and assignment bottom sheets.

## Decisions

- None yet.

## Pitfalls

- Less brand color variables are `@brand7-normal`, `@brand7-active`, `@brand7-light`, and `@brand7-disabled`; do not use undefined `@brand7`.

## External Resources

- None yet.
