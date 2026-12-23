# Changelog

All notable changes to Riff-game are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Modular song catalog with difficulty-based browsing.
- Offline song import tool with FFmpeg integration.
- Automatic BPM estimation and manual BPM configuration.
- Song metadata, audio and note validation.
- Configurable note timing offsets.
- Automated schema, import, synchronization and browser tests.

### Changed
- Refactored the game into a modular architecture (#1).
- Introduced the song catalog and offline tooling (#2).
- Unified playback options for imported and bundled songs.
- Implemented lazy loading of song audio.

### Fixed
- Windows compatibility of automated tests.
- Partial catalog writes through atomic index replacement.
- Concurrent catalog writes through exclusive locking.
- Navigation race conditions during asynchronous loading.
- Note offset synchronization during automatic guitar separation.

## Project origins

### Added
- Initial game implementation.
- Main HTML entry point.
- Project README.
