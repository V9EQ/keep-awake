# Keep Awake

A GNOME Shell **48–51** extension for preventing automatic suspend from Quick Settings.

## Installation

From a checkout, run `make install`. This requires GNU Make, Node.js, the GLib
schema tools, and `gnome-extensions`. Log out and back in, then enable the extension:

```sh
gnome-extensions enable keep-awake@v9eq.github.io
```

## Usage

Turn on the **Keep Awake** tile to prevent idle screen blanking, locking, and
suspend. Use the arrow for settings or to choose **15 minutes**, **30 minutes**,
**1 hour**, or **No timer**. Changing the duration restarts the countdown.
Keep Awake starts off and turns off on screen lock or timer expiry.

## Settings

| Setting | Effect |
| --- | --- |
| **Show panel icon** | Show the coffee cup while Keep Awake is active. |

## Removal

```sh
gnome-extensions disable keep-awake@v9eq.github.io
gnome-extensions uninstall keep-awake@v9eq.github.io
```

[Contributing](CONTRIBUTING.md) · [GPL-2.0-or-later](LICENSE)
