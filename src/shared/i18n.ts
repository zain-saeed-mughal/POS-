/**
 * Every label and message in the app: key → [English, Roman Urdu].
 * {name} is filled in from the params passed to translate().
 */
import type { Lang } from './types'

const S = {
  // ---- navigation
  'nav.dashboard': ['Dashboard', 'Dashboard'], 'nav.sale': ['Sale', 'Sale'], 'nav.history': ['Sales history', 'Purani sales'],
  'nav.myReceipts': ['My receipts', 'Meri receipts'], 'nav.returns': ['Returns', 'Wapsi'], 'nav.shift': ['Shift', 'Shift'],
  'nav.stock': ['Stock', 'Stock'], 'nav.tiers': ['Prices & categories', 'Qeematein aur categories'], 'nav.expenses': ['Expenses', 'Kharchay'],
  'nav.reports': ['Reports', 'Reports'], 'nav.users': ['Users', 'Users'], 'nav.backup': ['Backup', 'Backup'],
  'nav.audit': ['Activity log', 'Activity log'], 'nav.settings': ['Settings', 'Settings'], 'nav.logout': ['Log out', 'Log out'],
  // ---- shared words
  'c.save': ['Save', 'Save karein'], 'c.cancel': ['Cancel', 'Cancel'], 'c.close': ['Close', 'Band karein'], 'c.add': ['Add', 'Add karein'],
  'c.edit': ['Edit', 'Tabdeel karein'], 'c.delete': ['Delete', 'Delete karein'], 'c.print': ['Print', 'Print'], 'c.reprint': ['Reprint', 'Dobara print'],
  'c.view': ['View', 'Dekhein'], 'c.yes': ['Yes', 'Haan'], 'c.no': ['No', 'Nahi'], 'c.name': ['Name', 'Naam'], 'c.phone': ['Phone', 'Phone'],
  'c.notes': ['Notes', 'Notes'], 'c.date': ['Date', 'Tareekh'], 'c.time': ['Time', 'Waqt'], 'c.amount': ['Amount', 'Raqam'], 'c.qty': ['Qty', 'Tadaad'],
  'c.total': ['Total', 'Total'], 'c.status': ['Status', 'Status'], 'c.active': ['Active', 'Active'], 'c.inactive': ['Off', 'Band'],
  'c.saved': ['Saved', 'Save ho gaya'], 'c.loading': ['Loading…', 'Load ho raha hai…'], 'c.none': ['Nothing here yet', 'Abhi kuch nahi hai'],
  'c.all': ['All', 'Sab'], 'c.from': ['From', 'Se'], 'c.to': ['To', 'Tak'], 'c.reason': ['Reason', 'Wajah'], 'c.user': ['User', 'User'],
  'c.export': ['Export to Excel', 'Excel mein nikalein'], 'c.exported': ['Excel file saved', 'Excel file save ho gayi'],
  'c.more': ['Show more', 'Aur dikhayein'], 'c.up': ['Move up', 'Upar karein'], 'c.down': ['Move down', 'Neeche karein'], 'c.back': ['Back', 'Wapas'],
  'c.next': ['Next', 'Aagay'], 'c.printed': ['Sent to printer', 'Printer ko bhej diya'], 'c.category': ['Category', 'Category'],
  'c.printFailed': ['Saved, but printing failed. Check the printer, then use Reprint.', 'Save ho gaya, lekin print nahi hua. Printer check karein, phir Dobara print dabayein.'],
  // ---- date ranges
  'r.today': ['Today', 'Aaj'], 'r.yesterday': ['Yesterday', 'Kal'], 'r.week': ['This week', 'Is haftay'], 'r.month': ['This month', 'Is mahinay'], 'r.custom': ['Custom', 'Apni tareekh'],
  // ---- login and setup
  'login.who': ['Who is using the till?', 'Till kaun chala raha hai?'], 'login.pin': ['Enter PIN for {name}', '{name} ka PIN likhein'],
  'login.owner': ['Owner', 'Malik'], 'login.cashier': ['Cashier', 'Cashier'], 'login.locked': ['Locked after no activity. Enter your PIN to continue.', 'Kaam na honay par lock ho gaya. Jaari rakhnay ke liye PIN likhein.'],
  'setup.title': ['Set up your store', 'Apni dukaan set karein'], 'setup.shop': ['Shop details', 'Dukaan ki maloomat'], 'setup.owner': ['Owner account', 'Malik ka account'],
  'setup.tiers': ['Price tiers', 'Qeematein'], 'setup.tiersHelp': ['These become the buttons on the sale screen. Cost is what you pay per piece; it is used for profit and can be filled in later.', 'Yeh sale screen ke buttons banein ge. Cost woh raqam hai jo aap har piece ki detay hain; munafa isi se nikalta hai, baad mein bhi likh saktay hain.'],
  'setup.shopName': ['Shop name', 'Dukaan ka naam'], 'setup.address': ['Address', 'Pata'], 'setup.ownerName': ['Your name', 'Aap ka naam'], 'setup.username': ['Username', 'Username'],
  'setup.pin': ['PIN (4–6 digits)', 'PIN (4–6 hindsay)'], 'setup.pin2': ['Repeat PIN', 'PIN dobara likhein'], 'setup.pinHelp': ['Keep this PIN safe. Nobody can recover it for you.', 'Yeh PIN sambhal kar rakhein. Koi ise wapas nahi nikaal sakta.'],
  'setup.finish': ['Open the store', 'Dukaan kholein'], 'setup.restore': ['Restore from a backup instead', 'Is ke bajaye backup se wapas layein'], 'setup.addTier': ['Add a price', 'Qeemat add karein'],
  'setup.pinMismatch': ['The two PINs are different.', 'Dono PIN alag hain.'],
  // ---- owner PIN
  'pin.title': ['Owner PIN', 'Malik ka PIN'], 'pin.help': ['Ask the owner to enter their PIN.', 'Malik se PIN likhwayein.'], 'pin.ok': ['Confirm', 'Confirm karein'],
  // ---- shift
  'shift.openTitle': ['Open your shift', 'Apni shift kholein'], 'shift.openHelp': ['Count the cash in the drawer before the first sale.', 'Pehli sale se pehlay drawer ka cash ginein.'],
  'shift.opening': ['Opening cash', 'Shuru ka cash'], 'shift.open': ['Open shift', 'Shift kholein'], 'shift.close': ['Close shift', 'Shift band karein'],
  'shift.closeTitle': ['Close shift: {name}', 'Shift band karein: {name}'], 'shift.counted': ['Cash counted in drawer', 'Drawer mein gina hua cash'], 'shift.since': ['Open since {time}', '{time} se khuli hai'],
  'shift.confirmClose': ['Close this shift with {amount} counted? It cannot be reopened.', '{amount} ginti ke sath shift band karein? Dobara nahi khulegi.'],
  'shift.closed': ['Shift closed', 'Shift band ho gayi'], 'shift.expected': ['Expected cash', 'Hona chahiye tha'], 'shift.difference': ['Difference', 'Farq'],
  'shift.short': ['Short {amount}', '{amount} kam'], 'shift.excess': ['Excess {amount}', '{amount} zyada'], 'shift.exact': ['Exact', 'Barabar'],
  'shift.cashSales': ['Cash sales', 'Cash sales'], 'shift.walletSales': ['Wallet sales', 'Wallet sales'], 'shift.cardSales': ['Card sales', 'Card sales'],
  'shift.refunds': ['Cash refunds', 'Cash wapsi'], 'shift.expenses': ['Cash expenses', 'Cash kharchay'], 'shift.bills': ['Bills', 'Bills'],
  'shift.past': ['Recent shifts', 'Pichli shifts'], 'shift.others': ['Open shifts', 'Khuli shifts'], 'shift.printSlip': ['Print shift slip', 'Shift slip print karein'],
  'shift.opened': ['Opened', 'Khuli'], 'shift.closedAt': ['Closed', 'Band hui'], 'shift.none': ['You have no open shift.', 'Aap ki koi shift khuli nahi hai.'],
  'shift.heldLeft': ['{n} held bills are still waiting.', '{n} rokay huay bills abhi baqi hain.'],
  // ---- sale screen
  'sale.custom': ['Custom price', 'Apni qeemat'], 'sale.left': ['{n} left', '{n} baqi'], 'sale.empty': ['Tap a price to start a bill', 'Bill shuru karnay ke liye qeemat dabayein'],
  'sale.subtotal': ['Subtotal', 'Subtotal'], 'sale.discount': ['Discount', 'Discount'], 'sale.total': ['TOTAL', 'TOTAL'], 'sale.pieces': ['{n} pieces', '{n} pieces'],
  'sale.cash': ['Cash', 'Cash'], 'sale.wallet': ['Wallet', 'Wallet'], 'sale.card': ['Card', 'Card'], 'sale.split': ['Split', 'Split'],
  'sale.hold': ['Hold', 'Rokein'], 'sale.recall': ['Recall', 'Wapas layein'], 'sale.clear': ['Clear', 'Khali karein'],
  'sale.clearAsk': ['Remove everything from this bill?', 'Is bill se sab kuch hata dein?'], 'sale.saved': ['Sale saved — Invoice #{no}', 'Sale save ho gayi — Invoice #{no}'],
  'sale.received': ['Cash received', 'Mila hua cash'], 'sale.exact': ['Exact', 'Barabar'], 'sale.change': ['Change', 'Wapas dein'], 'sale.short': ['Still to pay', 'Abhi baqi'],
  'sale.enterExact': ['Leave empty for the exact amount', 'Barabar raqam ke liye khali chhor dein'], 'sale.confirm': ['Confirm sale', 'Sale pakki karein'], 'sale.lastChange': ['Change for last bill', 'Pichlay bill ka wapas'],
  'sale.payCash': ['Pay cash', 'Cash se payment'], 'sale.payWallet': ['JazzCash / Easypaisa', 'JazzCash / Easypaisa'], 'sale.payCard': ['Pay by card', 'Card se payment'], 'sale.paySplit': ['Split payment', 'Split payment'],
  'sale.walletAsk': ['Check that {amount} has arrived before you confirm.', 'Confirm karnay se pehlay dekh lein ke {amount} aa gaye hain.'], 'sale.remaining': ['Remaining', 'Baqi'],
  'sale.customTitle': ['Custom price item', 'Apni qeemat wali cheez'], 'sale.customItem': ['Custom item', 'Custom item'], 'sale.discountTitle': ['Discount on this bill', 'Is bill par discount'],
  'sale.discountGone': ['Discount removed because the bill changed. Approve it again if needed.', 'Bill badalnay par discount hat gaya. Zaroorat ho to dobara manzoor karwayein.'],
  'sale.heldTitle': ['Held bills', 'Rokay huay bills'], 'sale.held': ['Bill held', 'Bill rok diya'], 'sale.heldNone': ['No held bills', 'Koi bill ruka hua nahi'], 'sale.discard': ['Discard', 'Khatam karein'],
  'sale.discardAsk': ['Discard this held bill?', 'Yeh ruka hua bill khatam karein?'], 'sale.recallBusy': ['Finish or hold the current bill first.', 'Pehlay maujooda bill mukammal karein ya rokein.'],
  'sale.lowWarn': ['{tier}: only {left} in stock', '{tier}: stock mein sirf {left}'], 'sale.qtyMode': ['Quantity for last item', 'Aakhri cheez ki tadaad'],
  'sale.remove': ['Remove line', 'Line hatayein'], 'sale.more': ['One more', 'Ek aur'], 'sale.less': ['One less', 'Ek kam'], 'sale.noCategory': ['No category', 'Baghair category'],
  'sale.kiosk': ['Full screen', 'Poori screen'], 'sale.help': ['Shortcuts', 'Shortcuts'], 'sale.priceMoved': ['Prices were updated. Check the total and try again.', 'Qeematein update ho gayi hain. Total dekh kar dobara koshish karein.'],
  // ---- keyboard help
  'help.title': ['Keyboard shortcuts', 'Keyboard shortcuts'], 'help.tiers': ['Add the price shown on that button', 'Us button wali qeemat add karein'], 'help.qty': ['* then a number: quantity of the last item', '* phir number: aakhri cheez ki tadaad'],
  'help.cash': ['Pay cash', 'Cash'], 'help.wallet': ['Pay wallet', 'Wallet'], 'help.card': ['Pay card', 'Card'], 'help.split': ['Split payment', 'Split payment'], 'help.hold': ['Hold bill', 'Bill rokein'],
  'help.recall': ['Recall held bill', 'Ruka hua bill wapas layein'], 'help.discount': ['Discount (owner PIN)', 'Discount (malik ka PIN)'], 'help.del': ['Remove last line', 'Aakhri line hatayein'],
  'help.esc': ['Clear the bill / close a window', 'Bill khali karein / window band karein'], 'help.enter': ['Confirm', 'Confirm karein'], 'help.f1': ['Show this help', 'Yeh madad dikhayein'], 'help.custom': ['Custom price', 'Apni qeemat'],
  // ---- history
  'hist.search': ['Search invoice number', 'Invoice number dhoondein'], 'hist.invoice': ['Invoice', 'Invoice'], 'hist.cashier': ['Cashier', 'Cashier'], 'hist.paid': ['Paid by', 'Payment'],
  'hist.completed': ['Completed', 'Mukammal'], 'hist.void': ['Void', 'Cancel shuda'], 'hist.refunded': ['Refunded {amount}', '{amount} wapas kiye'], 'hist.voidBtn': ['Void this sale', 'Yeh sale cancel karein'],
  'hist.voidHelp': ['Stock goes back and the sale stops counting. Give the customer back {amount}. This cannot be undone.', 'Stock wapas aa jaye ga aur sale ginti se nikal jaye gi. Gahak ko {amount} wapas dein. Yeh wapas nahi ho sakta.'],
  'hist.voided': ['Sale voided', 'Sale cancel ho gayi'], 'hist.count': ['{n} bills', '{n} bills'],
  // ---- returns
  'ret.find': ['Find the bill', 'Bill dhoondein'], 'ret.findBtn': ['Find', 'Dhoondein'], 'ret.today': ["Today's bills", 'Aaj ke bills'], 'ret.pick': ['Choose what came back', 'Kya wapas aaya, chunein'],
  'ret.sold': ['Sold', 'Bika'], 'ret.already': ['Already returned', 'Pehlay wapas'], 'ret.returning': ['Returning', 'Wapas'], 'ret.refund': ['Refund', 'Wapas raqam'], 'ret.method': ['Refund by', 'Wapsi ka tareeqa'],
  'ret.tooOld': ['This bill is {days} days old. The limit is {limit} days. The owner can still allow it.', 'Yeh bill {days} din purana hai. Had {limit} din hai. Malik phir bhi ijazat de sakta hai.'],
  'ret.override': ['Allow this late return', 'Der se wapsi ki ijazat dein'], 'ret.submit': ['Refund {amount}', '{amount} wapas karein'], 'ret.done': ['Return saved — #{no}', 'Wapsi save ho gayi — #{no}'],
  'ret.reasonHint': ['For example: broken, wrong size', 'Maslan: toota hua, ghalat size'],
  // ---- stock
  'stk.overview': ['Overview', 'Overview'], 'stk.purchase': ['Purchase in', 'Maal aaya'], 'stk.adjust': ['Adjustment', 'Adjustment'], 'stk.count': ['Stock count', 'Stock ginti'],
  'stk.tier': ['Price tier', 'Qeemat'], 'stk.inStock': ['In stock', 'Stock mein'], 'stk.cost': ['Cost each', 'Cost fi piece'], 'stk.atCost': ['Value at cost', 'Cost par maliyat'], 'stk.atSale': ['Value at sale price', 'Sale price par maliyat'],
  'stk.low': ['Low', 'Kam'], 'stk.ok': ['OK', 'Theek'], 'stk.supplier': ['Supplier', 'Supplier'], 'stk.noSupplier': ['No supplier', 'Koi supplier nahi'], 'stk.newSupplier': ['New supplier', 'Naya supplier'],
  'stk.addRow': ['Add row', 'Row add karein'], 'stk.savePurchase': ['Save purchase', 'Purchase save karein'], 'stk.recentPurchases': ['Purchases this month', 'Is mahinay ki purchases'], 'stk.change': ['Change (+ or −)', 'Tabdeeli (+ ya −)'],
  'stk.saveAdjust': ['Save adjustment', 'Adjustment save karein'], 'stk.recentAdjust': ['Adjustments this month', 'Is mahinay ki adjustments'], 'stk.damaged': ['Damaged', 'Kharab'], 'stk.lost': ['Lost', 'Gum'],
  'stk.count_correction': ['Count correction', 'Ginti ki durusti'], 'stk.other': ['Other', 'Aur'], 'stk.counted': ['Counted', 'Gina hua'], 'stk.system': ['System', 'System'], 'stk.countHelp': ['Enter what you counted on the shelf. Leave a tier empty to skip it.', 'Shelf par jo gina woh likhein. Jo nahi gina usay khali chhor dein.'],
  'stk.apply': ['Apply corrections', 'Durusti lagayein'], 'stk.applyAsk': ['Correct the stock of {n} tiers?', '{n} qeematon ka stock durust karein?'], 'stk.applied': ['{n} tiers corrected', '{n} qeematein durust ho gayin'], 'stk.details': ['Items', 'Maal'],
  'stk.after': ['After: {n}', 'Baad mein: {n}'],
  // ---- tiers and categories
  'tier.title': ['Price tiers', 'Qeematein'], 'tier.label': ['Button label', 'Button ka naam'], 'tier.price': ['Sale price', 'Sale price'], 'tier.cost': ['Cost price', 'Cost price'], 'tier.alert': ['Low-stock alert at', 'Kam stock ki warning'],
  'tier.key': ['Shortcut key', 'Shortcut key'], 'tier.color': ['Colour', 'Rang'], 'tier.add': ['Add price tier', 'Qeemat add karein'], 'tier.edit': ['Edit price tier', 'Qeemat tabdeel karein'], 'tier.deleteAsk': ['Delete {name}?', '{name} delete karein?'],
  'cat.title': ['Categories', 'Categories'], 'cat.enabled': ['Show categories on the sale screen', 'Sale screen par categories dikhayein'], 'cat.new': ['New category', 'Nayi category'],
  // ---- expenses
  'exp.add': ['Add expense', 'Kharcha add karein'], 'exp.drawer': ['Paid from the cash drawer', 'Cash drawer se diya'], 'exp.drawerHelp': ['Lowers the expected cash of the open shift.', 'Khuli shift ka expected cash kam ho jaye ga.'], 'exp.deleteAsk': ['Delete this expense of {amount}?', '{amount} ka yeh kharcha delete karein?'],
  'exp.Rent': ['Rent', 'Kiraya'], 'exp.Electricity': ['Electricity', 'Bijli'], 'exp.Salary': ['Salary', 'Tankhwah'], 'exp.Tea/Food': ['Tea/Food', 'Chai/Khana'], 'exp.Transport': ['Transport', 'Transport'], 'exp.Other': ['Other', 'Aur'],
  // ---- reports and dashboard
  'rep.summary': ['Sales summary', 'Sales ka khulasa'], 'rep.tiers': ['By price', 'Qeemat ke hisaab se'], 'rep.categories': ['By category', 'Category ke hisaab se'], 'rep.profit': ['Profit', 'Munafa'], 'rep.cashiers': ['By cashier', 'Cashier ke hisaab se'],
  'rep.hourly': ['Busy hours', 'Masroof waqt'], 'rep.stock': ['Stock', 'Stock'], 'rep.gross': ['Total sales', 'Total sales'], 'rep.bills': ['Bills', 'Bills'], 'rep.average': ['Average bill', 'Ausat bill'], 'rep.discount': ['Discounts', 'Discounts'],
  'rep.returns': ['Returns', 'Wapsi'], 'rep.net': ['Net sales', 'Net sales'], 'rep.method': ['Payment method', 'Payment ka tareeqa'], 'rep.receivedCol': ['Received', 'Mila'], 'rep.refundedCol': ['Refunded', 'Wapas kiya'], 'rep.printZ': ['Print Z-report', 'Z-report print karein'],
  'rep.revenue': ['Sales', 'Sales'], 'rep.returnedQty': ['Returned qty', 'Wapas tadaad'], 'rep.cogs': ['Cost of goods sold', 'Bikay maal ki cost'], 'rep.grossProfit': ['Gross profit', 'Gross munafa'], 'rep.expenses': ['Expenses', 'Kharchay'], 'rep.netProfit': ['Net profit', 'Net munafa'],
  'rep.uncosted': ['{amount} of these sales had no cost price, so the real profit is lower. Set cost prices under Prices & categories; custom-price items never have one.', 'In mein se {amount} ki sales par cost price nahi thi, is liye asal munafa kam hai. Qeematein aur categories mein cost likhein; custom items ki cost nahi hoti.'],
  'rep.beforeDiscount': ['Sales here are before bill discounts.', 'Yahan sales discount se pehlay ki hain.'], 'rep.shiftHistory': ['Shift cash differences', 'Shifts ka cash farq'], 'rep.hour': ['Hour', 'Waqt'],
  'dash.sales': ["Today's net sales", 'Aaj ki net sales'], 'dash.bills': ["Today's bills", 'Aaj ke bills'], 'dash.profit': ["Today's profit", 'Aaj ka munafa'], 'dash.cash': ['Cash in drawer', 'Drawer mein cash'], 'dash.openShifts': ['Open shifts: {n}', 'Khuli shifts: {n}'],
  'dash.low': ['Low-stock prices', 'Kam stock wali qeematein'], 'dash.week': ['Net sales, last 7 days', 'Net sales, pichlay 7 din'], 'dash.top': ['Top 5 prices today', 'Aaj ki top 5 qeematein'], 'dash.noSales': ['No sales yet today', 'Aaj abhi koi sale nahi'],
  'dash.backupBad': ['The last automatic backup failed. Check the backup folder.', 'Pichla automatic backup nahi ho saka. Backup folder check karein.'],
  // ---- users
  'usr.add': ['Add user', 'User add karein'], 'usr.edit': ['Edit user', 'User tabdeel karein'], 'usr.role': ['Role', 'Role'], 'usr.resetPin': ['Reset PIN', 'PIN badlein'], 'usr.newPin': ['New PIN (4–6 digits)', 'Naya PIN (4–6 hindsay)'], 'usr.pinDone': ['PIN changed', 'PIN badal gaya'],
  // ---- backup
  'bak.folder': ['Backup folder', 'Backup folder'], 'bak.change': ['Change folder', 'Folder badlein'], 'bak.now': ['Backup now', 'Abhi backup lein'], 'bak.nowHelp': ['Choose a folder, for example a USB drive.', 'Folder chunein, maslan USB drive.'], 'bak.done': ['Backup saved: {path}', 'Backup save ho gaya: {path}'],
  'bak.auto': ['Back up automatically once a day and when the app closes', 'Rozana aur app band honay par khud backup lein'], 'bak.list': ['Backups in this folder (last 30 are kept)', 'Is folder ke backups (aakhri 30 rakhay jatay hain)'], 'bak.restore': ['Restore', 'Wapas layein'], 'bak.restoreFile': ['Restore from a file', 'File se wapas layein'],
  'bak.restoreAsk': ['Replace all current data with {file}? Sales made after that backup will disappear. A copy of the current data is kept first, then the app restarts.', 'Sara maujooda data {file} se badal dein? Us backup ke baad ki sales nahi rahein gi. Pehlay maujooda data ki copy rakhi jaye gi, phir app restart hogi.'],
  'bak.tip': ['Pick a folder that Google Drive syncs, or a USB drive, so a broken PC does not take the backups with it.', 'Google Drive wala folder ya USB chunein, taake PC kharab honay par backup bach jaye.'], 'bak.last': ['Last backup: {time}', 'Aakhri backup: {time}'], 'bak.never': ['No backup yet', 'Abhi koi backup nahi'],
  // ---- activity log
  'aud.action': ['Action', 'Kaam'], 'aud.details': ['Details', 'Tafseel'],
  // ---- settings
  'set.shop': ['Shop', 'Dukaan'], 'set.receipt': ['Receipt and printer', 'Receipt aur printer'], 'set.rules': ['Selling rules', 'Sale ke usool'], 'set.app': ['App', 'App'], 'set.logo': ['Logo on receipt', 'Receipt par logo'], 'set.pickLogo': ['Choose image', 'Tasveer chunein'], 'set.removeLogo': ['Remove', 'Hatayein'],
  'set.footer': ['Receipt footer', 'Receipt ka footer'], 'set.printer': ['Printer', 'Printer'], 'set.defaultPrinter': ['Windows default printer', 'Windows ka default printer'], 'set.width': ['Paper width', 'Paper ki chorai'], 'set.autoPrint': ['Print a receipt after every sale', 'Har sale ke baad receipt print karein'],
  'set.test': ['Test print', 'Test print'], 'set.negative': ['Allow selling below zero stock (with a warning)', 'Stock zero se neeche bechnay dein (warning ke sath)'], 'set.returnDays': ['Return limit (days)', 'Wapsi ki had (din)'], 'set.prefix': ['Invoice prefix', 'Invoice prefix'],
  'set.cashierExp': ['Cashiers can record petty cash', 'Cashier chhota kharcha likh saktay hain'], 'set.lock': ['Lock after no activity (minutes)', 'Kaam na honay par lock (minute)'], 'set.kiosk': ['Open the sale screen in full screen', 'Sale screen poori screen par kholein'], 'set.language': ['Language', 'Zubaan'],
  'set.demo': ['Load demo data', 'Demo data load karein'], 'set.demoHelp': ['Development only. Adds 2 cashiers (PIN 1111 and 2222), stock and 30 days of sales.', 'Sirf development ke liye. 2 cashier (PIN 1111 aur 2222), stock aur 30 din ki sales add karta hai.'],
  // ---- errors
  'err.unexpected': ['Something went wrong. Nothing was changed. Try again; details are in the log file.', 'Kuch ghalat ho gaya. Kuch tabdeel nahi hua. Dobara koshish karein; tafseel log file mein hai.'],
  'err.login': ['Please log in again.', 'Dobara log in karein.'], 'err.forbidden': ['Only the owner can do this.', 'Yeh sirf malik kar sakta hai.'], 'err.badPin': ['Wrong PIN.', 'PIN ghalat hai.'], 'err.tooManyTries': ['Too many wrong PINs. Wait {seconds} seconds.', 'Bohat dafa ghalat PIN. {seconds} second intezar karein.'],
  'err.pinFormat': ['The PIN must be 4 to 6 digits.', 'PIN 4 se 6 hindson ka hona chahiye.'], 'err.number': ['Enter a whole number from {min} to {max}.', '{min} se {max} tak poora number likhein.'], 'err.text': ['That value is not valid.', 'Yeh value theek nahi.'],
  'err.required': ['Fill in every required field.', 'Tamam zaroori khanay bharein.'], 'err.tooLong': ['Too long: {max} letters at most.', 'Bohat lamba: zyada se zyada {max} huroof.'], 'err.date': ['Enter a valid date.', 'Sahi tareekh likhein.'], 'err.range': ['The start date is after the end date.', 'Shuru ki tareekh aakhri tareekh ke baad hai.'],
  'err.emptyList': ['Add at least one line.', 'Kam az kam ek line add karein.'], 'err.notFound': ['Not found.', 'Nahi mila.'], 'err.alreadySetup': ['The store is already set up.', 'Dukaan pehlay se set hai.'], 'err.usernameTaken': ['That username is taken.', 'Yeh username pehlay se hai.'], 'err.nameTaken': ['That name is already used.', 'Yeh naam pehlay se hai.'],
  'err.selfLockout': ['You cannot turn off or demote your own account.', 'Aap apna account band ya kam nahi kar saktay.'], 'err.lastOwner': ['There must be at least one active owner.', 'Kam az kam ek active malik hona chahiye.'], 'err.userShiftOpen': ['Close this user’s shift first.', 'Pehlay is user ki shift band karein.'],
  'err.shortcut': ['The shortcut must be one letter or digit.', 'Shortcut ek harf ya hindsa hona chahiye.'], 'err.shortcutTaken': ['Key “{key}” is already used by another price.', 'Key “{key}” pehlay se kisi aur qeemat par hai.'], 'err.inUse': ['This has been used in records, so it cannot be deleted. Turn it off instead.', 'Yeh record mein istemal ho chuka hai, delete nahi ho sakta. Isay band kar dein.'],
  'err.prefix': ['Use only letters and digits in the prefix.', 'Prefix mein sirf huroof aur hindsay likhein.'], 'err.noShift': ['Open your shift before selling.', 'Bechnay se pehlay shift kholein.'], 'err.shiftAlreadyOpen': ['Your shift is already open.', 'Aap ki shift pehlay se khuli hai.'], 'err.shiftClosed': ['That shift is already closed.', 'Woh shift band ho chuki hai.'],
  'err.tierOff': ['{tier} is turned off.', '{tier} band hai.'], 'err.noStock': ['Not enough stock of {tier}: {left} left.', '{tier} ka stock kam hai: {left} baqi.'], 'err.heldGone': ['That held bill is no longer there.', 'Woh ruka hua bill ab nahi hai.'], 'err.discountTooBig': ['The discount is bigger than the bill.', 'Discount bill se zyada hai.'],
  'err.needApproval': ['The owner must approve this discount.', 'Is discount ke liye malik ki manzoori chahiye.'], 'err.priceChanged': ['A price has changed. Check the new total, then pay again.', 'Qeemat badal gayi hai. Naya total dekhein, phir dobara payment karein.'], 'err.overpaid': ['Wallet and card cannot be more than the total.', 'Wallet aur card total se zyada nahi ho saktay.'], 'err.underpaid': ['The payment is less than the total.', 'Payment total se kam hai.'],
  'err.notCompleted': ['This bill is void or not finished.', 'Yeh bill cancel hai ya mukammal nahi.'], 'err.hasReturns': ['Items from this bill were already returned, so it cannot be voided.', 'Is bill ki cheezein wapas ho chuki hain, cancel nahi ho sakta.'], 'err.voidShiftClosed': ['That shift is closed, so its cash is already counted. Use Returns instead.', 'Woh shift band hai aur cash gina ja chuka hai. Is ke bajaye Wapsi istemal karein.'],
  'err.invoiceNotFound': ['No bill with that number.', 'Is number ka koi bill nahi.'], 'err.allReturned': ['These items were already returned.', 'Yeh cheezein pehlay wapas ho chuki hain.'], 'err.returnTooOld': ['This bill is {days} days old; the limit is {limit}.', 'Yeh bill {days} din purana hai; had {limit} hai.'], 'err.noDrawer': ['No shift is open, so there is no cash drawer to pay from. Open a shift first.', 'Koi shift khuli nahi, is liye cash drawer nahi. Pehlay shift kholein.'],
  'err.zeroQty': ['Enter how many pieces to add or remove.', 'Likhein kitnay pieces add ya kam karnay hain.'], 'err.stockMoved': ['Stock of {tier} changed while you were counting. Reload and check it again.', 'Ginti ke dauran {tier} ka stock badal gaya. Reload kar ke dobara dekhein.'], 'err.backupFailed': ['Could not save the backup in {folder}. Is the drive connected and not full?', '{folder} mein backup save nahi hua. Drive lagi hai aur jagah hai?'],
  'err.badBackup': ['That file is not a usable backup. Your data was not changed.', 'Yeh file sahi backup nahi. Aap ka data nahi badla.'], 'err.noPrinter': ['No printer found. Connect one and choose it in Settings.', 'Koi printer nahi mila. Printer lagayein aur Settings mein chunein.'], 'err.printFailed': ['Printing failed: {why}', 'Print nahi hua: {why}'], 'err.nothingToPrint': ['No receipt to print yet.', 'Print karnay ke liye koi receipt nahi.'],
  'err.demo': ['Demo data only loads in development, before any sale is made.', 'Demo data sirf development mein, pehli sale se pehlay load hota hai.'], 'err.excel': ['Could not save the Excel file. Close it if it is open, then try again.', 'Excel file save nahi hui. Agar khuli hai to band karein, phir dobara koshish karein.']
} satisfies Record<string, [string, string]>

export type StringKey = keyof typeof S
export type Params = Record<string, string | number>

export function translate(lang: Lang, key: StringKey, params?: Params): string {
  const text = S[key][lang === 'ur' ? 1 : 0]
  return params ? text.replace(/\{(\w+)\}/g, (_, k: string) => String(params[k] ?? '')) : text
}
export const hasKey = (k: string): k is StringKey => k in S
