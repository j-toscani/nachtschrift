# Changelog

## [0.0.3](https://github.com/j-toscani/nachtschrift/compare/v0.0.2...v0.0.3) (2026-12-24)


### Features

* **ai:** label and summarize dreams with OpenAI ([#9](https://github.com/j-toscani/nachtschrift/issues/9)) ([#22](https://github.com/j-toscani/nachtschrift/issues/22)) ([cf8536c](https://github.com/j-toscani/nachtschrift/commit/cf8536ce583964ac637e85d67420958e10a742c2))
* **insights:** find commonalities across dreams ([#10](https://github.com/j-toscani/nachtschrift/issues/10)) ([#31](https://github.com/j-toscani/nachtschrift/issues/31)) ([72bae9b](https://github.com/j-toscani/nachtschrift/commit/72bae9b1a92da1ffcfa1cd51c935f8e7dd13b918))


### Bug Fixes

* **app:** explain a blocked or outdated journal instead of loading forever ([#33](https://github.com/j-toscani/nachtschrift/issues/33)) ([46dc925](https://github.com/j-toscani/nachtschrift/commit/46dc925757540b7ee42c133d72c6110bb365faa7))
* **storage:** give way to newer versions during upgrades ([#33](https://github.com/j-toscani/nachtschrift/issues/33)) ([f976104](https://github.com/j-toscani/nachtschrift/commit/f976104eccc896ba32de5831c4aacf428854fbdf))

## [0.0.2](https://github.com/j-toscani/nachtschrift/compare/v0.0.1...v0.0.2) (2026-12-22)


### Features

* **import:** import an export from the dream list ([#8](https://github.com/j-toscani/nachtschrift/issues/8)) ([ea9aa65](https://github.com/j-toscani/nachtschrift/commit/ea9aa6558b73c68f9af757c9f61e90f836fd2c0c))
* **import:** restore entries from an export ([#8](https://github.com/j-toscani/nachtschrift/issues/8)) ([64558ee](https://github.com/j-toscani/nachtschrift/commit/64558eeea222b62347126790ba90c23046135dd2))

## 0.0.1 (2026-12-22)


### Features

* **export:** build the journal export archive ([#7](https://github.com/j-toscani/nachtschrift/issues/7)) ([a33e8f6](https://github.com/j-toscani/nachtschrift/commit/a33e8f60cb7369fe6442faa39c2682dd34eda90b))
* **export:** export the journal from the dream list ([#7](https://github.com/j-toscani/nachtschrift/issues/7)) ([791e73c](https://github.com/j-toscani/nachtschrift/commit/791e73c08850befcf0be563a2fb34d14a8144571))
* **journal:** list and detail view with editing and deletion ([#5](https://github.com/j-toscani/nachtschrift/issues/5)) ([493ea69](https://github.com/j-toscani/nachtschrift/commit/493ea692d9b3856a277ad6d35cfc8c6828f011dd))
* **pwa:** make the app installable and usable offline ([#3](https://github.com/j-toscani/nachtschrift/issues/3)) ([94734f4](https://github.com/j-toscani/nachtschrift/commit/94734f44d9522145a30762cee68fabca489e2bb3))
* **pwa:** request persistent storage on start ([#3](https://github.com/j-toscani/nachtschrift/issues/3)) ([ec95ccd](https://github.com/j-toscani/nachtschrift/commit/ec95ccdf4f5de353011d8c139653027c08fd0b25))
* **recording:** record dreams and list them ([#4](https://github.com/j-toscani/nachtschrift/issues/4)) ([acb6c17](https://github.com/j-toscani/nachtschrift/commit/acb6c17a2ba007efa9896c6346789d7f5c5c5e1d))
* **storage:** add IndexedDB journal storage ([#4](https://github.com/j-toscani/nachtschrift/issues/4)) ([8b82c4d](https://github.com/j-toscani/nachtschrift/commit/8b82c4d2932f422cba6a213e0650f5000dd1037e))
* **storage:** get, update and delete journal entries ([#5](https://github.com/j-toscani/nachtschrift/issues/5)) ([83daf43](https://github.com/j-toscani/nachtschrift/commit/83daf43eed40637f13c1d1a62db1e76065608ba2))
* **storage:** track the transcription status of entries ([#6](https://github.com/j-toscani/nachtschrift/issues/6)) ([fa84e07](https://github.com/j-toscani/nachtschrift/commit/fa84e079ecfd23c30d5e827181f98bc26bf9d9dd))
* **transcription:** transcribe recordings on-device with Whisper ([#6](https://github.com/j-toscani/nachtschrift/issues/6)) ([3f69bde](https://github.com/j-toscani/nachtschrift/commit/3f69bde5dc6db6c44fbaab1eb400b9b79a597d74))


### Bug Fixes

* **preview:** serve the Whisper model like nginx does ([#6](https://github.com/j-toscani/nachtschrift/issues/6)) ([a691a22](https://github.com/j-toscani/nachtschrift/commit/a691a22e297028e46b483c1568d66cba76e02515))
* **transcription:** clear cached model files after a failed load ([#6](https://github.com/j-toscani/nachtschrift/issues/6)) ([19e2bcd](https://github.com/j-toscani/nachtschrift/commit/19e2bcda57a02eb71cbf169da96a51e4cb43adb0))
