# Resinite Luro

Windows x64 preview 0.2.0 for personal, offline Resident Evil PS5 story saves. Built on [GarlicTransfer](https://github.com/earthonion/GarlicTransfer) under GPLv3. See NOTICE.txt and LICENSE.

## What's new

The Backups page checks the original and working copy independently. A disconnected launcher no longer crashes the app on a broken output pipe. A lost backend ends the affected transfer without retrying.

![Connect screen](docs/connect.png)

## Preview limits

No physical PS5 transfer or in-game load has been verified. This release has no Requiem field editor or local worker payload. Remote processing needs separate service authorization and may send data to third parties. Some inherited controls and help text describe additional upstream features.

Keep a separate, restorable backup. Deleting a title can remove every slot. Do not delete valuable saves to test this preview. Use only disposable test data on your own account.

## Workflow

1. Run the unsigned Windows installer and choose a destination.
2. In Settings, review the remote service and save location. Connect a PS5 on your network and close the game.
3. Browse Download and choose your user and game. Luro Backups stores separate original and working copies plus a SHA-256 receipt. Finish and reboot the console.
4. Only unchanged downloads can pass the upload check. Choose the same console, owner and one downloaded title. Verify the backup before considering any deletion. Cancel if anything differs.
5. If transfer fails, keep the local copies and restore the independent backup through the console before playing. Do not automatically retry.

## Development

See BUILD.txt for packaging and the synthetic fixture. Keep credentials, game files and install artifacts outside Git. Publish the installer separately as a release asset.

The source includes the PlayStation-Titles data and its MIT notice. Save Garage informed the workflow. No Save Garage or ree-save-editor code was bundled.

