# Resinite Luro

Windows x64 preview 0.8.2 for personal, offline Grand Theft Auto VI and Resident Evil PS5 story saves. Built on [GarlicTransfer](https://github.com/earthonion/GarlicTransfer) under GPLv3. See NOTICE.txt and LICENSE.

## What's new in 0.8.2

- **Download** now selects only the visible search results when you use **Select visible**. The count tells you if a filter hides any previously selected saves.
- **Save editor** can take you straight to an invalid field with **Show error**, even when a search hides it. Closing the editor releases the previous form and its event handlers.
- **Backups** ignores out-of-order refreshes. Opening or checking a backup rechecks its folder without rescanning every other backup. **Check files** still reads and verifies the selected files each time.
- Searches reuse an index for the current list. The app loads each platform's title catalog on demand, builds file menus when opened, and shares one library scan after a download.
- The activity and save logs each retain up to 500 recent entries. Entries longer than 4,096 characters are shortened. Copy and bug reports use this recent history.

## What's new in 0.8.1

Requiem story saves show the in-game timestamp and controlled character. Check the slot and date before editing. Health uses each living player record's own maximum. Heal players affects all living player records, including inactive ones. Ammo shows mapped loaded counts and existing reserve stacks separately. Fill ammo uses base capacities, skips unrecognized weapons and keeps the chamber untouched. Upgraded magazines above base capacity are read-only. Supplies supports existing medical injector and antique coin stacks. Historical counters are now read-only.

Save changes writes the working copy. Keep an independent backup before using Save & encrypt. Local round trips verify data integrity. PS5 gameplay and individual game limits remain unverified.

Reference data includes [item codes](https://www.nexusmods.com/residentevilrequiem/articles/87), [base capacities](https://www.gamerguides.com/resident-evil-requiem/database/weapons/handguns), [reserve caps](https://www.nexusmods.com/residentevilrequiem/mods/265) and [player IDs](https://www.nexusmods.com/residentevilrequiem/mods/3351).

## What's new in 0.8.0

Choose Decrypt & edit, then select a slot if prompted. Recognized layouts open in the game editor. Search across categories, change the prefilled values and choose Save changes. Luro reopens the result in memory and checks all mapped values before writing your working copy. Close the editor to use Save & encrypt, then review before uploading. Keep a separate backup. In-game acceptance has not been tested. Editor caps are guardrails and may exceed game limits.

- Resident Evil Requiem story slots support credits, player health, ammo used and weapon counters. Model IDs and stock counts are read-only. Choose the system profile ending in --1 for clear points and customization. Loadout lists currently unlocked choices by game ID. Only valid locked entries can be unlocked. Invalid entries and bonus shop records remain read-only.
- Grand Theft Auto VI support is experimental and tested on synthetic JSAV files. Recognized balances, ability meters and selected numbered skills are available. Skills and meters can only be raised.
- Other files retain the advanced editor. It cannot automatically repair game checksums.

Based on Save Garage by NotHGM (https://github.com/NotHGM/save-garage)

Luro uses a modified, unofficial version of Save Garage, independent of NotHGM. See [additional terms](poc/garage/NOTICE). Requiem support adapts [RE Engine Save Editor](https://github.com/kvasszn/ree-save-editor/tree/3de477f22352fcdd2a88751e794844947f3ebae9).

## What's new in 0.7.3

Windows updates now recognize the uninstaller icon created by Setup. Checks for extra files and save storage remain enabled.

If 0.7.1 or 0.7.2 reports extra files, close Luro and check the installation folder. If uninstallerIcon.ico matches the [Luro icon](build/luro.ico) (SHA-256 6347da42e0338dc3d758eb4d1f5a0a15c754f401211970e61f8a20c429fbb21d), move that file outside the installation folder and reopen Luro. The older uninstaller also checks its own list, so running Setup directly cannot skip this step. Keep personal files and saves outside the application directory.

## What's new in 0.7.2

Downloads now open Save editor. Confirm Finish & edit to close Data Transfer, restart the PS5 and decrypt the chosen working copy with GarlicSaves. Cancel keeps the transfer session open. With multiple files, choose which one to edit. After decryption a single editable file opens automatically. For existing downloads, use Decrypt & edit in Save editor. Review the draft before saving. Uploading edits requires a separate action.

## What's new in 0.7.1

Luro now uses a sunset icon in Windows, the installer and the sidebar.

## What's new in 0.7.0

In Save editor, choose a local account and decrypt your save. The slot strip uses filename hints from the supplied GTA VI example. Check the full path before editing. In Hex mode, search for an integer, verify its offset independently and pin it to a category. Each card reads the current draft. Select a card to edit, review the offset, apply to draft and save changes. Pins are temporary and specific to the open workspace and file. For large files, pins and numeric searches apply to the loaded section only. Use Show bytes to navigate.

Categories in Advanced are manual labels. Repeated values can mean unrelated things. Keep a backup.

## What's new in 0.6.1

The console browser now includes Grand Theft Auto VI (PPSA01547) alongside individual Resident Evil titles. The editor and final transfer dialog show the game name and ID. Local imports use an unambiguous title ID from the file path until game metadata is available. If there is no catalog match the game stays unidentified. Identification alone does not verify game compatibility or repair checksums.

### Remove local game data

Select a downloaded game in Save editor and use More > Delete local data and backups. Close any open workspace first. Check the game, account and file list. The action covers all slots for this game and account, including original and working copies in Luro Backups across local console profiles. PS5 and cloud data, separate exports and unrelated recovery files remain unchanged. The Recycle Bin item is a single folder named Luro removed followed by the title ID and a random suffix. To recover it, restore that folder, then move its Saves and Luro Backups contents back to their matching paths under Save storage without overwriting newer files.

## Earlier changes in 0.6.0

The Console hub brings PS5 discovery and GarlicSaves access together. Download, Backups, Save editor and Send back share the new orange and charcoal interface.

In Save editor, open a decrypted file in Hex mode. Use the Value editor to find a whole number, choose a matching offset, enter the new value and preview it. Apply to draft updates the local editor. Save changes writes the workspace copy. Revert discards unsaved edits. Save & encrypt starts the separate GarlicSaves workflow. Keep an independent backup.

The editor supports signed and unsigned 8-, 16- and 32-bit numbers in either byte order. Large files are searched within the loaded section. Only the first 100 matches are listed. A matching number does not identify a game field. Manual hex edits do not repair game checksums.

## Earlier changes in 0.5.1

Windows setup and the updater check nested files against the packaged inventory. If a check stops an update, keep your original files and move personal items outside the app folder. The app now saves settings atomically, maintains a recovery copy, and removes abandoned installer downloads after 24 hours on startup. GitHub Actions runs the Windows test suite for pushes and pull requests.

## Updating

Install v0.5.0 manually once if you use v0.4.0 or earlier. Choose a dedicated app folder and keep saves elsewhere. On startup the Windows app checks this repository for newer releases, including previews. After a 10-second countdown it checks the installer size and SHA-256 against GitHub, installs and restarts. Choose Later to skip this session. Settings allows manual checks and retries. The home screen shows the installed version and its release notes. The Windows installer is unsigned.

## Earlier changes

Single PS5 save returns now use GarlicSaves for encryption followed by a separate re-sign job. Resinite Luro checks both returned image headers, records the final hash under Windows protection and opens transfer review. A matching hash confirms that the service output is unchanged. It cannot prove the PS5 will accept a signature.

Connect GarlicSaves directly on the Connect screen. Sign in in your browser, check the displayed code, then approve Resinite Luro. Windows encrypts the installation credential. Disconnect this PC clears the local credential. Revoke access on GarlicSaves separately. Existing users should authorize again.

The Backups page checks the original and working copy independently. A disconnected launcher no longer crashes the app on a broken output pipe. A lost backend ends the affected transfer without retrying.

![Connect screen](docs/connect.png)

## Preview limits

No physical PS5 transfer or in-game load has been verified. This release has no Requiem field editor or local worker payload. Remote processing needs separate service authorization and may send data to third parties. Some inherited controls and help text describe additional upstream features.

Keep a separate, restorable backup. Deleting a title can remove every slot. Do not delete valuable saves to test this preview. Use only disposable test data on your own account.

## Workflow

1. Run the unsigned Windows installer and choose an empty, dedicated folder. Uninstalling removes the application folder. Never install into a source, backup or download directory.
2. Select Connect GarlicSaves. After approval, review the save location in Settings. Connect a PS5 on your network and close the game.
3. Browse Download and choose your user and game. Luro Backups stores separate original and working copies plus a SHA-256 receipt. Finish and reboot the console.
4. In Save editor, decrypt one downloaded PS5 image and keep its original account and title. Save changes in the workspace, then choose **Save & encrypt**. Approve remote processing and wait for both jobs. The app opens Send back for review. Only original files and results recorded on this PC can pass verification. Choose the same console, owner and one downloaded title. Verify the backup before considering any deletion. Cancel if anything differs.
5. If transfer fails, keep the local copies and restore the independent backup through the console before playing. Do not automatically retry.

## Development

See BUILD.txt for packaging and the synthetic fixture. Keep credentials, game files and install artifacts outside Git. Publish the installer separately as a release asset.

The source includes the PlayStation-Titles data and its MIT notice. Save Garage informed the workflow. No Save Garage or ree-save-editor code was bundled.

