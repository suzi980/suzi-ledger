# Third-party notices

Suzi Ledger's own source is released under the MIT License (see `LICENSE`).
Bundled or optional third-party components keep their own licenses:

- **SheetJS Community Edition 0.18.5** (`app/assets/www/vendor/xlsx.full.min.js`): Apache License 2.0. License text is included at `app/assets/www/vendor/SheetJS-LICENSE.txt`. Used offline for reading/writing `.xlsx` files. This repository does not use the SheetJS CDN at runtime.
- **llama.cpp runtime binaries** (optional; not committed to this source repository): MIT License, see `app/libs/llama.cpp.LICENSE.txt`. The optional GGUF language model is not distributed with this project and is subject to its own model license.
- **Emoji glyphs** used in the interface are rendered by the user's operating system/font; this repository does not redistribute an emoji font.

No credentials, private signing keys, user ledgers or real-device backups are part of this repository.
