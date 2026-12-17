# Dollar Store POS

A till for one fixed-price shop. It runs entirely on one Windows PC and never uses the internet.

## Install

1. Run `Dollar-Store-POS-Setup-1.0.0.exe` on Windows 10 or 11 (64-bit).
2. Windows may say "Windows protected your PC", because the installer is not signed (a signing certificate costs money). Choose **More info**, then **Run anyway**.
3. Open **Dollar Store POS** from the desktop.

Uninstalling leaves the shop's data in place. To update, run the newer installer over the old one.

## First run

1. Enter the shop name, address and phone. They are printed on receipts.
2. Create the owner account with a 4–6 digit PIN. **Nobody can recover a lost PIN.** Add a second owner under **Users** so there is always a way in.
3. Check the price tiers. Fill in what each piece costs you, or profit will look too high.
4. Under **Stock → Stock count**, enter how many pieces you have in each price now.
5. Add your cashiers under **Users**.
6. Under **Backup**, choose a folder outside this PC: a USB drive, or a folder that Google Drive for desktop syncs.

## Every day

1. Tap your name and enter your PIN.
2. Count the drawer and open your shift.
3. Sell. At the end, **Shift → Close shift**, count the cash, and the slip shows whether it is short or over.

Expected cash = opening cash + cash sales − cash refunds − expenses paid from the drawer.

## Printer

1. Install the printer's Windows driver and print a Windows test page.
2. In the driver's settings choose the right paper (58 mm or 80 mm) and turn on the cutter if it has one.
3. In **Settings → Receipt and printer** pick the printer and paper width, then press **Test print**.

If a print fails the sale is already saved. Use **Reprint** in the message, or open the bill in **Sales history** (cashiers: **My receipts**). Reprints are marked REPRINT.

## Shortcuts (F1 shows them in the app)

| Key | Does | Key | Does |
|---|---|---|---|
| 1–9 | Add that price | F6 | Hold bill |
| `*` then number | Quantity of the highlighted line | F7 | Recall held bill |
| `+` | Custom price | F8 | Discount (owner PIN) |
| F2 | Cash | Del | Remove the highlighted line |
| F3 | JazzCash/Easypaisa | Esc | Clear the bill, or close a window |
| F4 | Card | Enter | Confirm |
| F5 | Split payment | F1 | Help |

Fastest cash bill: prices, **F2**, amount, **Enter**. For the exact amount, just **F2**, **Enter**.
After `*5`, press Enter (or wait a second) before the next price, or its digit joins the quantity.

## Backup and restore

- The app backs up once a day and whenever it closes, and keeps the newest 30 files.
- **Backup now** saves a copy to any folder you pick.
- **Restore** replaces everything with the chosen backup after the owner PIN, then restarts. Your current data is first copied to `pos-before-restore-….db` in the data folder.
- New PC: install, then choose **Restore from a backup instead** on the first setup screen.

Data folder: `%APPDATA%\Dollar Store POS` (`pos.db`, `logs`, `backups`).

## Rules worth knowing

- **Void** works only while that sale's shift is open. After that the cash is already counted, so use **Returns**.
- **Returns** can be started by a cashier but need the owner's PIN. A refund is based on what was actually paid, after any discount.
- Cash refunds and "paid from the cash drawer" expenses come out of your own open shift, or the newest open one if you have none.
- **Custom price** items have no cost, so they count as pure profit. The Profit report says how much of the sales that affects.
- Five wrong PINs in a row pause PIN entry for 30 seconds.

## For developers

Needs Node 22 or newer. No compiler is required.

```
npm install
npx install-electron  # downloads Electron if npm did not
npm run dev           # run with live reload; Settings has "Load demo data"
npm test              # money, stock, permission and backup rules
npm run test:e2e      # drives the real app through the acceptance checklist
npm run dist          # builds the installer into dist/
```

Building in a very deep folder can fail on Windows' 260-character path limit; use a short path such as `C:\pos`.

`src/main` holds the database, rules and IPC, `src/preload` the single typed bridge, `src/renderer` the React screens, `src/shared` the types and every label (`i18n.ts`). Roles are enforced in `src/main/handlers.ts`.
