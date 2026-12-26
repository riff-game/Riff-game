# Changelog

All notable changes to Riff-game are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added
- Notes for uploaded and online songs follow the beat and the melody: easier levels stay on the beat, higher tones are further right and a repeated riff has the same notes. Best scores of these songs start again.
- Online duels: create a room, send the link, and play the same song at the same time with live scores.
- Duels on one device with two fretboards, A S D F G against H J K L ; or touch.
- The game can be installed as an app with its own name and icon.
- Tab icon drawn as a guitar pick with the bolt from the game logo.
- Keys can be changed for both players, in Settings and on the multiplayer screens.
- Menu music starts by itself where the browser allows sound without a click.
- Menu music plays only in the window in use when the game is open more than once, and the panel says when the browser waits for a click.
- Stage lights reach the floor, glow at the lamps and leave pools of light on the stage.
- Music panel is shown on every screen with menu music.
- Your own songs can be saved to the Library in any difficulty. They stay there after the game is closed.
- The page `/upload` lets the owner of the website share songs with every player, protected by a password.
- The game remembers the last difficulty, song and tab, the duel song and your recorded parts.
- Players can type their names on the multiplayer screens. The names show in the score bar, in the results and to the online rival.
- The crowd reacts to how you play: cheers for the multiplier, a groan for a lost combo, boos for many misses and a verdict after the song.
- Speakers and the kick drum move with the bass and the kick that are really playing.
- The stage in the menu can be clicked: speakers, drums, lights, the banner and people in the crowd.
- A S D F G buttons on the home screen press down and play a string.
- Buttons have short, soft sounds from recordings.
- Settings fit on one screen without scrolling.
- Music panel in the menu with an on/off button and a volume fader.
- Menu music with its own volume setting. It stays silent during songs, recording and in the guitar rack.
- Cloudflare configuration for the site and the room server. Tests, tools and docs are no longer published with the game.
- Sharps and flats: hold ↑ or ↓ while recording, or tap a note in the part editor. Marked notes show ♯ or ♭ in the game.
- Guitar rack with an amp, three cabinets, overdrive, chorus, delay, reverb and five presets. It shapes every synthesized guitar in the game.
- MIDI export of your own song, for use with VST plugins in a DAW.
- 3D concert stage with a rosewood fretboard, amps, drums, lights, crowd, sparks and pyrotechnics, drawn with a bundled Three.js.
- Recording screen with a REC lamp, timer, note counter and notes that travel along the fretboard.
- Printed gig poster for every song.
- Graphics setting (Low, Auto, High) and a flat view for devices without hardware WebGL 2.
- Drums, bass and a count-in for the 50 generated game songs.
- Pause menu with a resume countdown; the game also pauses when its tab is hidden.
- Settings for volume, note speed and timing offset.
- Personal best scores and grades in Song Select and on the results screen.
- Hit effects, combo display, multiplier and beat lines on the fretboard.
- Keyboard navigation in the song list and Escape as Back.
- Modular song catalog with difficulty-based browsing.
- Offline song import tool with FFmpeg integration.
- Automatic BPM estimation and manual BPM configuration.
- Song metadata, audio and note validation.
- Configurable note timing offsets.
- Automated schema, import, synchronization and browser tests.

### Changed
- Redesigned menus, Song Select, settings and results: gaffer tape labels, a paper setlist and an amplifier-style display.
- Redesigned home screen with a preview of the controls.
- Escape pauses a running song instead of ending it.
- Results show Perfect, Good and missed notes separately.
- Refactored the game into a modular architecture (#1).
- Introduced the song catalog and offline tooling (#2).
- Unified playback options for imported and bundled songs.
- Implemented lazy loading of song audio.

### Fixed
- Song Select was empty in production: game songs, popular songs and the library are selectable again.
- Key presses during the countdown no longer count as misses.
- Notes no longer pop into view on tall screens.
- Song artwork loads when the game is hosted in a subfolder, and shows in the Song Select background.
- Clipped logo and footer in Song Select; the footer no longer covers long screens.
- Tests that called live services or failed without FFmpeg.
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
