/* ==========================================================================
   iMoments (formerly Mori Album) — front-end (vanilla JS, no build step)
   ========================================================================== */
(function () {
  'use strict';

  var MAX_SIZE = 20 * 1024 * 1024; // Telegram Bot API getFile download limit
  var PAGE_SIZE = 120;
  // iPhone photo compatibility: HEIC/HEIF and TIFF/TIF are converted to JPEG client-side.
  var HEIC_MIME_RE = /^image\/(heic|heif)(-sequence)?$/i;
  var TIFF_MIME_RE = /^image\/(tiff?|x-tiff|x-tif)$/i;
  var HEIC_LOADER = '/heic-to-loader.js'; // ES module that lazy-imports the CSP-safe heic-to build from jsDelivr
  var PAKO_CDN = 'https://cdn.jsdelivr.net/npm/pako@2.1.0/dist/pako.min.js';
  var UTIF_CDN = 'https://cdn.jsdelivr.net/npm/utif@3.1.0/UTIF.js';
  var CONVERT_MAX_DIM = 4096;   // keep full resolution up to 4096px on the long edge
  var CONVERT_QUALITY = 0.9;
  var THEME_KEY = 'moriAlbumTheme';
  var LANG_KEY = 'moriAlbumLang';
  var LAYOUT_KEY = 'moriAlbumLayout';
  var EMOJIS = ['📁', '📸', '🌄', '🧾', '💼', '🏡', '🖥️', '✈️', '🎉', '🎂', '🎈', '🍕', '🐾', '🎓', '💡', '🎵', '🚗', '🌊', '🏔️', '🥳', '🌱'];
  var COLORS = ['#0ea5e9', '#38bdf8', '#10b981', '#14b8a6', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#84cc16', '#64748b'];

  // -------------------------------------------------------------------------
  // i18n
  // -------------------------------------------------------------------------
  var I18N = {
    en: {
      langToggle: 'Switch language',
      themeToggle: 'Toggle light / dark theme',
      brandSub: 'Private Cloud · Telegram + Cloudflare D1',
      searchPlaceholder: 'Search photos, albums, tags…',
      lock: 'Lock',
      upload: 'Upload',
      statusCloud: 'Telegram Cloud · Unlimited',
      statusSynced: 'Synced · D1 Index',
      library: 'LIBRARY',
      allPhotos: 'All Photos',
      favorites: 'Favorites',
      recent: 'Recent',
      byDate: 'By Date',
      albums: 'ALBUMS',
      newAlbum: 'New album',
      settings: 'Settings',
      footer: 'Made by <span class="ltr">Mori</span> with ❤️',
      loginSub: 'Enter your password to unlock your private album.',
      passwordPlaceholder: 'Password',
      unlock: 'Unlock',
      unlocking: 'Unlocking…',
      loginEmpty: 'Enter your password.',
      wizardTitle: 'Set up iMoments',
      wizardSub: 'Three quick steps — about 2 minutes. Your photos go straight to your own private Telegram channel.',
      step1Title: 'Connect your Telegram bot',
      step1Guide: '1. Open @BotFather on Telegram and send /newbot (or /token for an existing bot).<br>2. Copy the token it gives you and paste it below.',
      openBotFather: 'Open @BotFather',
      tokenPlaceholder: '123456789:AAH…',
      verify: 'Verify',
      verifying: 'Verifying…',
      tokenRequired: 'Paste your bot token first.',
      connected: 'connected!',
      botConnected: 'Bot @{username} connected.',
      step2Title: 'Create a private channel & connect it',
      step2Guide: '1. Create a private Telegram channel, then add your bot as an Admin (Post messages + Delete messages).<br>2. Send any message like “hi” in the channel, then tap Auto-Detect.',
      autoDetect: 'Auto-Detect Channel',
      detecting: 'Looking for your channel…',
      manualLabel: 'or paste the Channel ID manually',
      save: 'Save',
      channelDetected: 'Channel “{title}” connected.',
      step3Title: 'Set your unlock password',
      step3Guide: 'This password protects the album on this site. Only a PBKDF2-SHA256 hash (100,000 iterations) is stored — never the password itself.',
      pwPlaceholder: 'New password (min 8 characters)',
      pwConfirmPlaceholder: 'Repeat password',
      pwShort: 'Use at least 8 characters.',
      pwMismatch: 'The passwords do not match.',
      finish: 'Finish & Open Album',
      finishing: 'Finishing…',
      wizardDone: 'All set! Welcome to your private album.',
      resultsFor: 'Results for “{q}”',
      photoCount: '{n} photos',
      photoCountOne: '1 photo',
      noAlbums: 'No albums yet',
      emptyTitle: 'No photos yet',
      emptyText: 'Tap Upload or drag & drop photos here. They go straight to your private Telegram channel.',
      emptySearchTitle: 'Nothing found',
      emptySearchText: 'No photo matches “{q}”. Try another filename, tag or caption.',
      emptyFavTitle: 'No favorites yet',
      emptyFavText: 'Tap the heart on any photo to keep it here.',
      emptyAlbumTitle: 'This album is empty',
      emptyAlbumText: 'Upload into this album, or open a photo and pick this album from Details.',
      favorite: 'Add to favorites',
      zoom: 'Zoom',
      download: 'Download original',
      editInfo: 'Details',
      close: 'Close',
      albumLabel: 'Album',
      noAlbum: 'No album',
      tagsLabel: 'Tags',
      tagsPlaceholder: 'nature, trip, 2026',
      captionLabel: 'Caption',
      captionPlaceholder: 'Add a note…',
      dateLabel: 'Date',
      sizeLabel: 'Size',
      dimsLabel: 'Dimensions',
      addedOn: 'Added',
      of: 'of',
      saveChanges: 'Save changes',
      saved: 'Saved',
      delete: 'Delete photo',
      deleted: 'Photo deleted.',
      deleteConfirmTitle: 'Delete this photo?',
      deleteConfirmText: 'It will be removed from your D1 index and from your private Telegram channel.',
      cancel: 'Cancel',
      deleteBtn: 'Delete',
      settingsTitle: 'Settings',
      connection: 'Connection',
      botLabel: 'Telegram bot',
      channelLabel: 'Private channel',
      testConnection: 'Test Connection',
      testing: 'Testing…',
      testOk: 'Connection is healthy',
      security: 'Security',
      currentPassword: 'Current password',
      newPassword: 'New password (min 8 characters)',
      updatePassword: 'Update password',
      passwordUpdated: 'Password updated. Other sessions were signed out.',
      backup: 'Backup & Restore',
      exportHint: 'Metadata only — your photos stay in your Telegram channel; this JSON lets you restore albums, tags and favorites.',
      exportIndex: 'Export Index (JSON)',
      importIndex: 'Import Index (JSON)',
      exportDone: 'Index exported.',
      importing: 'Importing…',
      importDone: 'Restored {a} albums and {p} photos.',
      signOut: 'Lock album',
      newAlbumTitle: 'New Album',
      editAlbumTitle: 'Edit Album',
      nameLabel: 'Name (English)',
      nameFaLabel: 'Name (Persian)',
      iconLabel: 'Icon',
      colorLabel: 'Color',
      saveAlbum: 'Save',
      deleteAlbum: 'Delete album',
      deleteAlbumConfirm: 'Your photos stay safe in All Photos and Telegram! They only become unassigned from this album.',
      albumNameRequired: 'Give the album a name.',
      albumSaved: 'Album saved.',
      albumDeleted: 'Album deleted.',
      uploadTitle: 'Upload photos',
      uploadModalHint: 'Pick the destination album, then choose your files.',
      uploadAlbumLabel: 'Add to album',
      uploadNoAlbum: 'No album / All Photos',
      uploadChoose: 'Choose files',
      promptTitle: '{n} photos selected — put them in an album?',
      promptTitleOne: '1 photo selected — put it in an album?',
      promptHint: 'Name a new album and the whole batch lands in it — or pick an existing album.',
      createAlbum: 'Create Album',
      existingAlbum: 'Existing album',
      promptNewBadge: 'New',
      promptAlbumPlaceholder: 'Album name (e.g. Trip to Kish)',
      promptAllPhotos: 'All Photos (No album)',
      promptUploadNew: 'Upload to this album',
      promptUploadExisting: 'Upload to album',
      promptUploadAll: 'Upload to All Photos',
      creatingAlbum: 'Creating album…',
      albumCreated: 'Album “{album}” created.',
      uploadBatchDoneAlbum: '{n} uploaded to “{album}”.',
      webhookActive: 'Webhook active',
      webhookError: 'Webhook error: {msg}',
      moveToAlbum: 'Move to Album',
      moveInstantHint: 'Saves instantly when you pick an album',
      movedToAlbum: 'Moved to {album}',
      removedFromAlbum: 'Removed from album',
      moveNoAlbums: 'No albums yet — create one first.',
      deckTabMonths: 'Months',
      deckTabAlbums: 'Albums',
      deckTabsLabel: 'Timeline and album decks',
      albumsDeckKicker: 'ALBUM DECKS',
      albumsDeckHint: 'Tap a deck to open its album · 📌 pins it to the front',
      albumDeckOpen: 'Open album {name}',
      pinAlbum: 'Pin album',
      unpinAlbum: 'Unpin album',
      albumPinned: 'Album pinned.',
      albumUnpinned: 'Album unpinned.',
      viewMasonry: 'Masonry view',
      viewGrid: 'Grid view',
      loadMore: 'Load more',
      navPhotos: 'Photos',
      navAlbums: 'Albums',
      navPinned: 'Pinned',
      navSearch: 'Search',
      navSettings: 'Settings',
      timelineKicker: 'PINNED TIMELINE',
      timelineHint: 'Tap a deck to jump to its month',
      deckJump: 'Jump to {month}',
      editMonthLabel: 'Name this month',
      monthLabelPlaceholder: 'Name this month (e.g. Birthday)',
      monthLabelTag: 'Month label',
      monthLabelSaved: 'Month label saved.',
      monthLabelCleared: 'Month label removed.',
      pinMonth: 'Pin month to top',
      unpinMonth: 'Unpin month',
      pinned: 'Pinned',
      monthPinned: 'Month pinned to top.',
      monthUnpinned: 'Month unpinned.',
      uploading: 'Uploading',
      uploaded: 'Uploaded',
      failed: 'Failed',
      uploadTrayTitle: 'Uploads',
      uploadFailed: 'Upload failed.',
      tooLargeFile: '“{name}” is {size} MB — the limit is 20 MB per file (Telegram Bot API download limit).',
      networkError: 'Network error. Check your connection.',
      uploadBatchDone: '{n} uploaded to Telegram Cloud.',
      uploadBatchErrors: '{n} files could not be uploaded.',
      uploadBatchErrorsOne: '1 file could not be uploaded.',
      convertingPhoto: 'Converting photo (HEIC/TIFF) to JPEG…',
      convertFallback: 'Couldn’t convert “{name}” to JPEG — uploading the original file instead.',
      imageLoadError: 'Could not load this image.',
      dropTitle: 'Drop to upload to Telegram Cloud',
      dropSub: 'Original quality · 20 MB max per file',
      bootError: 'Could not reach the album server. Check your connection and try again.',
      retry: 'Retry',
      channelRequired: 'Paste the channel ID first.'
    },
    fa: {
      langToggle: 'تغییر زبان',
      themeToggle: 'تغییر تم روشن / تیره',
      brandSub: 'ابر خصوصی · تلگرام + D1 کلادفلر',
      searchPlaceholder: 'جستجوی عکس، آلبوم، برچسب…',
      lock: 'قفل',
      upload: 'بارگذاری',
      statusCloud: 'ابر تلگرام · نامحدود',
      statusSynced: 'همگام · ایندکس D1',
      library: 'کتابخانه',
      allPhotos: 'همه عکس‌ها',
      favorites: 'علاقه‌مندی‌ها',
      recent: 'اخیر',
      byDate: 'بر اساس تاریخ',
      albums: 'آلبوم‌ها',
      newAlbum: 'آلبوم جدید',
      settings: 'تنظیمات',
      footer: 'ساخته شده توسط <span class="ltr">Mori</span> با ❤️',
      loginSub: 'گذرواژه‌ات را وارد کن تا آلبوم خصوصی‌ات باز شود.',
      passwordPlaceholder: 'گذرواژه',
      unlock: 'باز کردن',
      unlocking: 'در حال باز کردن…',
      loginEmpty: 'گذرواژه را وارد کن.',
      wizardTitle: 'راه‌اندازی iMoments',
      wizardSub: 'سه قدم سریع، حدود دو دقیقه. عکس‌ها مستقیم به کانال خصوصی تلگرام خودت می‌روند.',
      step1Title: 'ربات تلگرام را وصل کن',
      step1Guide: '۱. در تلگرام <span dir="ltr">@BotFather</span> را باز کن و <span dir="ltr">/newbot</span> بفرست (یا برای ربات قبلی <span dir="ltr">/token</span>).<br>۲. توکنی که می‌دهد را کپی کن و پایین بچسبان.',
      openBotFather: 'باز کردن <span dir="ltr">@BotFather</span>',
      tokenPlaceholder: '123456789:AAH…',
      verify: 'تأیید',
      verifying: 'در حال بررسی…',
      tokenRequired: 'اول توکن ربات را بچسبان.',
      connected: 'متصل شد!',
      botConnected: 'ربات @{username} متصل شد.',
      step2Title: 'کانال خصوصی بساز و وصلش کن',
      step2Guide: '۱. یک کانال خصوصی در تلگرام بساز و ربات را به‌عنوان ادمین اضافه کن (دسترسی ارسال و حذف پیام).<br>۲. یک پیام مثل «سلام» در کانال بفرست، بعد «تشخیص خودکار» را بزن.',
      autoDetect: 'تشخیص خودکار کانال',
      detecting: 'در حال پیدا کردن کانال…',
      manualLabel: 'یا شناسه کانال را دستی وارد کن',
      save: 'ذخیره',
      channelDetected: 'کانال «{title}» متصل شد.',
      step3Title: 'گذرواژه قفل را تعیین کن',
      step3Guide: 'این گذرواژه از آلبوم در این سایت محافظت می‌کند. فقط هش PBKDF2-SHA256 (صد هزار دور) ذخیره می‌شود، نه خود گذرواژه.',
      pwPlaceholder: 'گذرواژه جدید (حداقل ۸ کاراکتر)',
      pwConfirmPlaceholder: 'تکرار گذرواژه',
      pwShort: 'حداقل ۸ کاراکتر لازم است.',
      pwMismatch: 'گذرواژه‌ها یکسان نیستند.',
      finish: 'پایان و باز کردن آلبوم',
      finishing: 'در حال اتمام…',
      wizardDone: 'همه‌چیز آماده است! به آلبوم خصوصی‌ات خوش آمدی.',
      resultsFor: 'نتایج برای «{q}»',
      photoCount: '{n} عکس',
      photoCountOne: '۱ عکس',
      noAlbums: 'هنوز آلبومی نیست',
      emptyTitle: 'هنوز عکسی نیست',
      emptyText: 'دکمه «بارگذاری» را بزن یا عکس‌ها را همین‌جا رها کن. عکس‌ها مستقیم به کانال خصوصی تلگرام می‌روند.',
      emptySearchTitle: 'چیزی پیدا نشد',
      emptySearchText: 'هیچ عکسی با «{q}» پیدا نشد. نام فایل، برچسب یا توضیح دیگری را امتحان کن.',
      emptyFavTitle: 'هنوز علاقه‌مندی‌ای نیست',
      emptyFavText: 'قلب روی هر عکسی را بزن تا اینجا بماند.',
      emptyAlbumTitle: 'این آلبوم خالی است',
      emptyAlbumText: 'در همین آلبوم بارگذاری کن، یا یک عکس را باز کن و از «جزئیات» این آلبوم را انتخاب کن.',
      favorite: 'افزودن به علاقه‌مندی‌ها',
      zoom: 'بزرگ‌نمایی',
      download: 'دانلود فایل اصلی',
      editInfo: 'جزئیات',
      close: 'بستن',
      albumLabel: 'آلبوم',
      noAlbum: 'بدون آلبوم',
      tagsLabel: 'برچسب‌ها',
      tagsPlaceholder: 'طبیعت، سفر، ۱۴۰۵',
      captionLabel: 'توضیح',
      captionPlaceholder: 'یادداشتی اضافه کن…',
      dateLabel: 'تاریخ',
      sizeLabel: 'حجم',
      dimsLabel: 'ابعاد',
      addedOn: 'افزوده‌شده',
      of: 'از',
      saveChanges: 'ذخیره تغییرات',
      saved: 'ذخیره شد',
      delete: 'حذف عکس',
      deleted: 'عکس حذف شد.',
      deleteConfirmTitle: 'این عکس حذف شود؟',
      deleteConfirmText: 'این عکس از ایندکس D1 و از کانال خصوصی تلگرام حذف می‌شود.',
      cancel: 'انصراف',
      deleteBtn: 'حذف',
      settingsTitle: 'تنظیمات',
      connection: 'اتصال',
      botLabel: 'ربات تلگرام',
      channelLabel: 'کانال خصوصی',
      testConnection: 'تست اتصال',
      testing: 'در حال تست…',
      testOk: 'اتصال برقرار است',
      security: 'امنیت',
      currentPassword: 'گذرواژه فعلی',
      newPassword: 'گذرواژه جدید (حداقل ۸ کاراکتر)',
      updatePassword: 'به‌روزرسانی گذرواژه',
      passwordUpdated: 'گذرواژه عوض شد و نشست‌های دیگر خارج شدند.',
      backup: 'پشتیبان‌گیری و بازیابی',
      exportHint: 'فقط متادیتا — عکس‌ها در کانال تلگرام می‌مانند؛ این فایل JSON برای بازگرداندن آلبوم‌ها، برچسب‌ها و علاقه‌مندی‌هاست.',
      exportIndex: 'دریافت ایندکس (JSON)',
      importIndex: 'بازیابی ایندکس (JSON)',
      exportDone: 'ایندکس ذخیره شد.',
      importing: 'در حال بازیابی…',
      importDone: '{a} آلبوم و {p} عکس بازیابی شد.',
      signOut: 'قفل آلبوم',
      newAlbumTitle: 'آلبوم جدید',
      editAlbumTitle: 'ویرایش آلبوم',
      nameLabel: 'نام (انگلیسی)',
      nameFaLabel: 'نام (فارسی)',
      iconLabel: 'آیکون',
      colorLabel: 'رنگ',
      saveAlbum: 'ذخیره',
      deleteAlbum: 'حذف آلبوم',
      deleteAlbumConfirm: 'عکس‌ها پاک نمی‌شن و تو همه عکس‌ها و تلگرام می‌مونن! فقط از این آلبوم جدا می‌شن.',
      albumNameRequired: 'یک نام برای آلبوم بنویس.',
      albumSaved: 'آلبوم ذخیره شد.',
      albumDeleted: 'آلبوم حذف شد.',
      uploadTitle: 'بارگذاری عکس‌ها',
      uploadModalHint: 'آلبوم مقصد را انتخاب کن، بعد فایل‌هایت را انتخاب کن.',
      uploadAlbumLabel: 'افزودن به آلبوم',
      uploadNoAlbum: 'بدون آلبوم / همه عکس‌ها',
      uploadChoose: 'انتخاب فایل‌ها',
      promptTitle: '{n} عکس انتخاب شد — تو یه آلبوم جدید بذاریم؟',
      promptTitleOne: '۱ عکس انتخاب شد — تو یه آلبوم جدید بذاریم؟',
      promptHint: 'اسم آلبوم جدید رو بنویس تا کل این دسته بره توش — یا یه آلبوم موجود انتخاب کن.',
      createAlbum: 'ساخت آلبوم جدید',
      existingAlbum: 'آلبوم موجود',
      promptNewBadge: 'جدید',
      promptAlbumPlaceholder: 'اسم آلبوم (مثلاً سفر کیش)',
      promptAllPhotos: 'همه عکس‌ها (بدون آلبوم)',
      promptUploadNew: 'بارگذاری در این آلبوم',
      promptUploadExisting: 'بارگذاری در آلبوم',
      promptUploadAll: 'بارگذاری در همه عکس‌ها',
      creatingAlbum: 'در حال ساخت آلبوم…',
      albumCreated: 'آلبوم «{album}» ساخته شد.',
      uploadBatchDoneAlbum: '{n} عکس در «{album}» بارگذاری شد.',
      webhookActive: 'وبهوک فعال است',
      webhookError: 'خطای وبهوک: {msg}',
      moveToAlbum: 'انتقال به آلبوم',
      moveInstantHint: 'همین‌که آلبوم را انتخاب کنی فوری ذخیره می‌شود',
      movedToAlbum: 'به «{album}» منتقل شد',
      removedFromAlbum: 'از آلبوم خارج شد',
      moveNoAlbums: 'هنوز آلبومی نیست — اول یکی بساز.',
      deckTabMonths: 'ماه‌ها',
      deckTabAlbums: 'آلبوم‌ها',
      deckTabsLabel: 'خط زمانی و دسته‌های آلبوم',
      albumsDeckKicker: 'دسته‌های آلبوم',
      albumsDeckHint: 'روی هر دسته بزن تا آلبومش باز شود · 📌 به اول می‌چسباندش',
      albumDeckOpen: 'باز کردن آلبوم {name}',
      pinAlbum: 'سنجاق کردن آلبوم',
      unpinAlbum: 'برداشتن سنجاق آلبوم',
      albumPinned: 'آلبوم سنجاق شد.',
      albumUnpinned: 'سنجاق آلبوم برداشته شد.',
      viewMasonry: 'نمای ستونی',
      viewGrid: 'نمای شبکه‌ای',
      loadMore: 'بیشتر',
      navPhotos: 'عکس‌ها',
      navAlbums: 'آلبوم‌ها',
      navPinned: 'پین‌شده‌ها',
      navSearch: 'جستجو',
      navSettings: 'تنظیمات',
      timelineKicker: 'خط زمانی سنجاق‌شده',
      timelineHint: 'روی هر دسته بزن تا به همان ماه برود',
      deckJump: 'رفتن به {month}',
      editMonthLabel: 'نام‌گذاری این ماه',
      monthLabelPlaceholder: 'اسم این ماه (مثلاً تولد)',
      monthLabelTag: 'برچسب ماه',
      monthLabelSaved: 'نام ماه ذخیره شد.',
      monthLabelCleared: 'نام ماه حذف شد.',
      pinMonth: 'سنجاق کردن این ماه به بالا',
      unpinMonth: 'برداشتن سنجاق این ماه',
      pinned: 'سنجاق‌شده',
      monthPinned: 'ماه به بالا سنجاق شد.',
      monthUnpinned: 'سنجاق ماه برداشته شد.',
      uploading: 'در حال بارگذاری',
      uploaded: 'بارگذاری شد',
      failed: 'ناموفق',
      uploadTrayTitle: 'بارگذاری‌ها',
      uploadFailed: 'بارگذاری ناموفق بود.',
      tooLargeFile: '«{name}» {size} مگابایت است — سقف هر فایل ۲۰ مگابایت است (محدودیت دانلود Telegram Bot API).',
      networkError: 'خطای شبکه. اتصالت را بررسی کن.',
      uploadBatchDone: '{n} فایل در ابر تلگرام ذخیره شد.',
      uploadBatchErrors: '{n} فایل بارگذاری نشد.',
      uploadBatchErrorsOne: '۱ فایل بارگذاری نشد.',
      convertingPhoto: 'در حال تبدیل عکس به JPEG…',
      convertFallback: 'تبدیل «{name}» به JPEG ممکن نشد — فایل اصلی بارگذاری می‌شود.',
      imageLoadError: 'این عکس بارگذاری نشد.',
      dropTitle: 'رها کن تا در ابر تلگرام ذخیره شود',
      dropSub: 'کیفیت اصلی · حداکثر ۲۰ مگابایت برای هر فایل',
      bootError: 'به سرور آلبوم دسترسی پیدا نشد. اتصالت را بررسی کن و دوباره امتحان کن.',
      retry: 'تلاش دوباره',
      channelRequired: 'اول شناسه کانال را وارد کن.'
    }
  };

  // -------------------------------------------------------------------------
  // State
  // -------------------------------------------------------------------------
  var state = {
    lang: 'en',
    theme: 'light',
    layout: 'masonry',
    status: null,
    albums: [],
    photos: [],
    total: 0,
    monthLabels: {},
    pinnedMonths: [],
    pinnedAlbums: [],
    deckTab: 'months',
    loading: false,
    reqSeq: 0,
    view: 'all',
    albumId: null,
    query: '',
    afterAlbumSave: null,
    pendingUploadAlbumSet: false,
    pendingUploadAlbumId: null,
    pendingBatchFiles: [],
    promptMode: 'new',
    promptIcon: '📁',
    promptBusy: false,
    movePhotoId: null,
    lightboxList: [],
    lightboxIndex: -1,
    uploads: [],
    uploadSeq: 0,
    uploadQueue: Promise.resolve(),
    lastConvertToastAt: 0,
    batchSeq: 0,
    trayTimer: null,
    wizard: { botUsername: '', channelId: '', channelTitle: '' },
    editingAlbumId: null,
    albumColor: '#0ea5e9',
    confirmResolver: null
  };

  // -------------------------------------------------------------------------
  // Tiny helpers
  // -------------------------------------------------------------------------
  function $(sel, root) { return (root || document).querySelector(sel); }
  function $$(sel, root) { return Array.prototype.slice.call((root || document).querySelectorAll(sel)); }
  function asEl(x) { return typeof x === 'string' ? $(x) : x; }

  function esc(s) {
    return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  }

  function t(key, vars) {
    var dict = I18N[state.lang] || I18N.en;
    var s = dict[key] != null ? dict[key] : (I18N.en[key] != null ? I18N.en[key] : key);
    if (vars) {
      Object.keys(vars).forEach(function (k) { s = s.split('{' + k + '}').join(String(vars[k])); });
    }
    return s;
  }

  function isFa() { return state.lang === 'fa'; }
  function localeTag() { return isFa() ? 'fa-IR' : 'en-US'; }

  function fmtNum(n) {
    try { return Number(n).toLocaleString(localeTag()); } catch (e) { return String(n); }
  }

  function setBusy(btn, busy) {
    if (!btn) return;
    btn.disabled = !!busy;
    btn.classList.toggle('is-busy', !!busy);
  }
  function btnLabel(btn, text) {
    if (!btn) return;
    var span = btn.querySelector('span');
    if (span) span.textContent = text; else btn.textContent = text;
  }
  function setError(x, msg) {
    var el = asEl(x);
    if (!el) return;
    el.textContent = msg;
    el.hidden = false;
  }
  function hideError(x) {
    var el = asEl(x);
    if (!el) return;
    el.textContent = '';
    el.hidden = true;
  }
  function showResult(x, msg, ok) {
    var el = asEl(x);
    if (!el) return;
    el.textContent = msg;
    el.className = 'result-line ' + (ok ? 'ok' : 'err');
    el.hidden = false;
  }
  function hideResult(x) {
    var el = asEl(x);
    if (!el) return;
    el.textContent = '';
    el.hidden = true;
  }

  function toast(msg, kind) {
    var wrap = $('#toast-wrap');
    if (!wrap) return;
    var el = document.createElement('div');
    el.className = 'toast ' + (kind === 'err' ? 'err' : 'ok');
    el.setAttribute('dir', 'auto');
    el.textContent = msg;
    wrap.appendChild(el);
    setTimeout(function () {
      el.classList.add('out');
      setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 280);
    }, 3800);
  }

  async function api(path, opts) {
    var options = Object.assign({ credentials: 'same-origin', headers: {} }, opts || {});
    if (options.body && !(options.body instanceof FormData) && typeof options.body !== 'string') {
      options.headers['Content-Type'] = 'application/json';
      options.body = JSON.stringify(options.body);
    }
    var res = await fetch(path, options);
    var data = null;
    try { data = await res.json(); } catch (e) { data = null; }
    if (!res.ok) {
      var msg = data && data.error ? data.error : ('Request failed (' + res.status + ')');
      var err = new Error(msg);
      err.status = res.status;
      err.data = data;
      throw err;
    }
    return data;
  }

  // -------------------------------------------------------------------------
  // Dates & formatting
  // -------------------------------------------------------------------------
  function pad2(n) { return n < 10 ? '0' + n : String(n); }

  function parseDateOnly(str) {
    if (!str) return null;
    var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(str);
    if (!m) return null;
    return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  }

  function photoDate(p) {
    var d = parseDateOnly(p.takenDate);
    if (d) return d;
    var c = new Date(p.createdAt || Date.now());
    return isNaN(c.getTime()) ? new Date() : c;
  }

  function dateKey(p) {
    if (p.takenDate && /^\d{4}-\d{2}-\d{2}/.test(p.takenDate)) return p.takenDate.slice(0, 10);
    var c = new Date(p.createdAt || Date.now());
    if (isNaN(c.getTime())) return new Date().toISOString().slice(0, 10);
    return c.getFullYear() + '-' + pad2(c.getMonth() + 1) + '-' + pad2(c.getDate());
  }

  function formatMonthLabel(key) {
    var d = parseDateOnly(key + '-01');
    try { return new Intl.DateTimeFormat(localeTag(), { month: 'long', year: 'numeric' }).format(d); } catch (e) { return key; }
  }
  function formatDayLabel(key) {
    var d = parseDateOnly(key);
    try { return new Intl.DateTimeFormat(localeTag(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(d); } catch (e) { return key; }
  }
  function formatShortDate(p) {
    try { return new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'short', year: 'numeric' }).format(photoDate(p)); } catch (e) { return dateKey(p); }
  }
  function formatLongDate(p) {
    try { return new Intl.DateTimeFormat(localeTag(), { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(photoDate(p)); } catch (e) { return dateKey(p); }
  }
  function formatDateTime(iso) {
    var d = new Date(iso || Date.now());
    if (isNaN(d.getTime())) return '—';
    try { return new Intl.DateTimeFormat(localeTag(), { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(d); } catch (e) { return String(iso); }
  }
  function formatBytes(n) {
    if (!n) return '—';
    if (n < 1024) return n + ' B';
    if (n < 1048576) return Math.round(n / 1024) + ' KB';
    return (n / 1048576).toFixed(1) + ' MB';
  }
  function dateFromTimestamp(ts) {
    var d = new Date(ts || Date.now());
    if (isNaN(d.getTime())) d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  // -------------------------------------------------------------------------
  // Theme & Language
  // -------------------------------------------------------------------------
  function applyTheme(theme) {
    state.theme = theme === 'dark' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', state.theme);
    try { localStorage.setItem(THEME_KEY, state.theme); } catch (e) { /* ignore */ }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', state.theme === 'dark' ? '#071614' : '#e8f4fb');
  }

  function applyLang(lang) {
    state.lang = lang === 'fa' ? 'fa' : 'en';
    try { localStorage.setItem(LANG_KEY, state.lang); } catch (e) { /* ignore */ }
    var html = document.documentElement;
    html.lang = state.lang;
    html.dir = state.lang === 'fa' ? 'rtl' : 'ltr';
    $$('[data-i18n]').forEach(function (el) { el.textContent = t(el.getAttribute('data-i18n')); });
    $$('[data-i18n-html]').forEach(function (el) { el.innerHTML = t(el.getAttribute('data-i18n-html')); });
    $$('[data-i18n-placeholder]').forEach(function (el) { el.setAttribute('placeholder', t(el.getAttribute('data-i18n-placeholder'))); });
    $$('[data-i18n-title]').forEach(function (el) { el.setAttribute('title', t(el.getAttribute('data-i18n-title'))); });
    $$('[data-lang-code]').forEach(function (el) { el.textContent = state.lang === 'fa' ? 'EN' : 'فا'; });
    refreshUploadPromptText();
    renderAll();
  }

  function renderAll() {
    $$('.seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-layout') === state.layout); });
    if (state.status && state.status.authenticated && !$('#screen-app').hidden) {
      renderAlbumsNav();
      updateHeader();
      if (!state.loading) renderGallery();
      renderTray();
      if (!$('#lightbox').hidden) renderLightbox();
      var v = $('#set-version');
      if (v) v.textContent = 'v' + (state.status.version || '1.0.0');
    }
    if (!$('#screen-wizard').hidden) renderWizard();
  }

  // -------------------------------------------------------------------------
  // Screens
  // -------------------------------------------------------------------------
  function showScreen(id) {
    ['screen-boot', 'screen-login', 'screen-wizard', 'screen-app'].forEach(function (s) {
      var el = document.getElementById(s);
      if (el) el.hidden = s !== id;
    });
    closeSidebar();
  }

  function bootError(err) {
    showScreen('screen-boot');
    var card = $('.boot-card');
    if (!card || card.querySelector('.boot-error')) return;
    var box = document.createElement('div');
    box.className = 'form-error boot-error';
    box.textContent = t('bootError') + (err && err.message ? ' (' + err.message + ')' : '');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn btn-ghost';
    btn.textContent = t('retry');
    btn.addEventListener('click', function () {
      box.remove();
      btn.remove();
      refreshStatus();
    });
    card.appendChild(box);
    card.appendChild(btn);
  }

  async function refreshStatus() {
    try {
      var status = await api('/api/status');
      state.status = status;
      applyMonthMeta(status);
      if (!status.setupComplete) { openWizard(status.setup || {}); return; }
      if (!status.authenticated) { showLogin(); return; }
      await enterApp();
    } catch (err) {
      bootError(err);
    }
  }

  // -------------------------------------------------------------------------
  // Login
  // -------------------------------------------------------------------------
  function showLogin() {
    showScreen('screen-login');
    hideError('#login-error');
    var input = $('#login-password');
    if (input) {
      input.value = '';
      setTimeout(function () { input.focus(); }, 60);
    }
  }

  async function doLogin(e) {
    if (e) e.preventDefault();
    var input = $('#login-password');
    var errEl = $('#login-error');
    var btn = $('#login-btn');
    hideError(errEl);
    if (!input.value) { setError(errEl, t('loginEmpty')); return; }
    setBusy(btn, true);
    btnLabel(btn, t('unlocking'));
    try {
      await api('/api/auth/login', { method: 'POST', body: { password: input.value } });
      input.value = '';
      await refreshStatus();
    } catch (err) {
      setError(errEl, err.message);
      input.select();
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('unlock'));
    }
  }

  // -------------------------------------------------------------------------
  // Setup wizard
  // -------------------------------------------------------------------------
  function openWizard(setup) {
    state.wizard.botUsername = setup.botUsername || '';
    state.wizard.channelId = setup.channelId || '';
    state.wizard.channelTitle = setup.channelTitle || '';
    $('#w1-token').value = '';
    $('#w2-channel').value = state.wizard.channelId || '';
    $('#w3-password').value = '';
    $('#w3-confirm').value = '';
    hideError('#w1-error'); hideError('#w2-error'); hideError('#w3-error');
    renderWizard();
    showScreen('screen-wizard');
  }

  function renderWizard() {
    var w = state.wizard;
    var s1 = w.botUsername ? 'done' : 'active';
    var s2 = !w.botUsername ? 'locked' : (w.channelId ? 'done' : 'active');
    var s3 = !w.channelId ? 'locked' : 'active';
    var step1 = $('#wstep-1'), step2 = $('#wstep-2'), step3 = $('#wstep-3');
    if (!step1) return;
    step1.setAttribute('data-state', s1);
    step2.setAttribute('data-state', s2);
    step3.setAttribute('data-state', s3);
    var b1 = $('#w1-badge');
    b1.hidden = !w.botUsername;
    b1.textContent = w.botUsername ? '✅ @' + w.botUsername + ' ' + t('connected') : '';
    var b2 = $('#w2-badge');
    b2.hidden = !w.channelId;
    if (w.channelId) {
      b2.innerHTML = '✅ ' + esc(w.channelTitle || 'Private channel') + ' · <span dir="ltr">' + esc(w.channelId) + '</span>';
    } else {
      b2.textContent = '';
    }
    var manual = $('#w2-channel');
    if (manual && document.activeElement !== manual) manual.value = w.channelId || '';
  }

  async function wizardVerifyBot() {
    var input = $('#w1-token');
    var errEl = $('#w1-error');
    var btn = $('#w1-verify');
    hideError(errEl);
    var token = input.value.trim();
    if (!token) { setError(errEl, t('tokenRequired')); return; }
    setBusy(btn, true);
    btnLabel(btn, t('verifying'));
    try {
      var res = await api('/api/setup/bot', { method: 'POST', body: { token: token } });
      var changedBot = state.wizard.botUsername && state.wizard.botUsername !== res.botUsername;
      state.wizard.botUsername = res.botUsername;
      if (changedBot || !state.wizard.botUsername) { state.wizard.channelId = ''; state.wizard.channelTitle = ''; }
      input.value = '';
      renderWizard();
      toast(t('botConnected', { username: res.botUsername }), 'ok');
      setTimeout(function () { var c = $('#w2-detect'); if (c) c.focus(); }, 60);
    } catch (err) {
      setError(errEl, err.message);
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('verify'));
    }
  }

  async function wizardDetect() {
    var errEl = $('#w2-error');
    var btn = $('#w2-detect');
    hideError(errEl);
    setBusy(btn, true);
    btnLabel(btn, t('detecting'));
    try {
      var res = await api('/api/setup/channel/detect', { method: 'POST' });
      state.wizard.channelId = res.channelId;
      state.wizard.channelTitle = res.channelTitle;
      renderWizard();
      toast(t('channelDetected', { title: res.channelTitle }), 'ok');
    } catch (err) {
      setError(errEl, err.message);
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('autoDetect'));
    }
  }

  async function wizardSaveChannel() {
    var errEl = $('#w2-error');
    var btn = $('#w2-save');
    hideError(errEl);
    var channelId = $('#w2-channel').value.trim();
    if (!channelId) { setError(errEl, t('channelRequired')); $('#w2-channel').focus(); return; }
    setBusy(btn, true);
    btnLabel(btn, t('testing'));
    try {
      var res = await api('/api/setup/channel', { method: 'POST', body: { channelId: channelId } });
      state.wizard.channelId = res.channelId;
      state.wizard.channelTitle = res.channelTitle;
      renderWizard();
      toast(t('channelDetected', { title: res.channelTitle }), 'ok');
    } catch (err) {
      setError(errEl, err.message);
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('save'));
    }
  }

  async function wizardFinish() {
    var errEl = $('#w3-error');
    var btn = $('#w3-finish');
    hideError(errEl);
    var pw = $('#w3-password').value;
    var cf = $('#w3-confirm').value;
    if (pw.length < 8) { setError(errEl, t('pwShort')); return; }
    if (pw !== cf) { setError(errEl, t('pwMismatch')); return; }
    setBusy(btn, true);
    btnLabel(btn, t('finishing'));
    try {
      await api('/api/setup/password', { method: 'POST', body: { password: pw } });
      toast(t('wizardDone'), 'ok');
      await refreshStatus();
    } catch (err) {
      setError(errEl, err.message);
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('finish'));
    }
  }

  // -------------------------------------------------------------------------
  // App entry
  // -------------------------------------------------------------------------
  async function enterApp() {
    showScreen('screen-app');
    applyLang(state.lang);
    syncTopbarHeight();
    syncAppHeight();
    var s = state.status || {};
    var setBot = $('#set-bot');
    if (setBot) setBot.textContent = s.botUsername ? '@' + s.botUsername : '—';
    var setCh = $('#set-channel');
    if (setCh) setCh.textContent = s.channelTitle ? (s.channelTitle + (s.channelId ? ' · ' + s.channelId : '')) : '—';
    try {
      await loadAlbums();
      await loadPhotos(true);
    } catch (err) {
      if (err.status === 401) { showLogin(); return; }
      toast(err.message, 'err');
    }
  }

  async function loadAlbums() {
    var data = await api('/api/albums');
    state.albums = data.albums || [];
    if (Array.isArray(data.pinnedAlbums)) {
      var pin = [];
      data.pinnedAlbums.forEach(function (x) {
        var n = Number(x);
        if (n > 0 && pin.indexOf(n) === -1) pin.push(n);
      });
      state.pinnedAlbums = pin;
    }
    if (state.view === 'album' && state.albumId != null) {
      var still = state.albums.filter(function (a) { return a.id === state.albumId; })[0];
      if (!still) { state.view = 'all'; state.albumId = null; }
    }
    renderAlbumsNav();
    updateHeader();
  }

  function findAlbumById(id) {
    id = Number(id);
    for (var i = 0; i < state.albums.length; i++) if (state.albums[i].id === id) return state.albums[i];
    return null;
  }
  function albumLabelById(id) {
    var a = findAlbumById(id);
    return a ? ((a.icon || '📁') + ' ' + albumName(a)) : '';
  }
  function isAlbumPinned(id) {
    return state.pinnedAlbums.indexOf(Number(id)) !== -1;
  }
  function albumPinIndex(id) {
    return state.pinnedAlbums.indexOf(Number(id));
  }

  // Newest created albums first (created_at DESC, id DESC as a tie-breaker).
  function albumCreatedTs(a) {
    var t = a && a.createdAt ? Date.parse(a.createdAt) : NaN;
    return isNaN(t) ? 0 : t;
  }
  function compareAlbumsNewestFirst(a, b) {
    var ta = albumCreatedTs(a), tb = albumCreatedTs(b);
    if (ta !== tb) return tb - ta;
    return (b.id || 0) - (a.id || 0);
  }
  // Sidebar: real albums (with photos) at the top, newest first; empty 0-photo starter albums below.
  function orderedAlbumsForSidebar() {
    return state.albums.slice().sort(function (a, b) {
      var ea = (a.count || 0) === 0 ? 1 : 0, eb = (b.count || 0) === 0 ? 1 : 0;
      if (ea !== eb) return ea - eb;
      return compareAlbumsNewestFirst(a, b);
    });
  }
  // ALBUM DECKS: hide empty 0-photo albums (unless pinned or currently open); pinned float above unpinned,
  // and every other album is ordered newest-created first.
  function albumsForDeck() {
    return state.albums.filter(function (a) {
      if ((a.count || 0) > 0) return true;
      if (isAlbumPinned(a.id)) return true;
      return !state.query && state.view === 'album' && state.albumId === a.id;
    }).sort(function (a, b) {
      var pa = albumPinIndex(a.id), pb = albumPinIndex(b.id);
      if (pa !== pb) {
        if (pa === -1) return 1;
        if (pb === -1) return -1;
        return pa - pb;
      }
      return compareAlbumsNewestFirst(a, b);
    });
  }

  function currentAlbum() {
    if (state.albumId == null) return null;
    return state.albums.filter(function (a) { return a.id === state.albumId; })[0] || null;
  }
  function albumName(a) {
    if (!a) return '';
    return (isFa() && a.nameFa) ? a.nameFa : a.name;
  }

  function renderAlbumsNav() {
    var wrap = $('#albums-nav');
    if (!wrap) return;
    if (!state.albums.length) {
      wrap.innerHTML = '<div class="side-empty">' + esc(t('noAlbums')) + '</div>';
      return;
    }
    var activeView = state.query ? null : state.view;
    wrap.innerHTML = orderedAlbumsForSidebar().map(function (a) {
      var active = activeView === 'album' && state.albumId === a.id;
      return '<div class="album-row' + (active ? ' active' : '') + '">' +
        '<button class="nav-item' + (active ? ' active' : '') + '" type="button" data-album-id="' + a.id + '">' +
          '<span class="album-emoji">' + esc(a.icon || '📁') + '</span>' +
          '<span class="album-name">' + esc(albumName(a)) + '</span>' +
          '<span class="nav-count">' + esc(fmtNum(a.count || 0)) + '</span>' +
        '</button>' +
        '<button class="mini-btn album-row-edit" type="button" data-action="edit-album" data-album="' + a.id + '" title="' + esc(t('editAlbumTitle')) + '" aria-label="' + esc(t('editAlbumTitle')) + '"><svg class="ico"><use href="#i-pencil"/></svg></button>' +
      '</div>';
    }).join('');
  }

  function effectiveView() { return state.query ? 'search' : state.view; }

  function updateNavActive() {
    var activeView = state.query ? null : state.view;
    $$('.side-nav .nav-item').forEach(function (btn) {
      btn.classList.toggle('active', btn.getAttribute('data-view') === activeView);
    });
    $$('#albums-nav .nav-item').forEach(function (btn) {
      var active = activeView === 'album' && Number(btn.getAttribute('data-album-id')) === state.albumId;
      btn.classList.toggle('active', active);
      var row = btn.closest ? btn.closest('.album-row') : null;
      if (row) row.classList.toggle('active', active);
    });
    updateMobileNav();
  }

  function updateMobileNav() {
    var nav = $('#mobile-nav');
    if (!nav) return;
    var sb = $('#sidebar');
    var sidebarOpen = !!(sb && sb.classList.contains('open'));
    var settingsOpen = !!($('#settings-modal') && !$('#settings-modal').hidden);
    var activeEl = document.activeElement;
    var searchFocused = !!(activeEl && activeEl.id === 'search-input');
    var activeKey = null;
    if (settingsOpen) activeKey = 'settings';
    else if (state.query || searchFocused) activeKey = 'search';
    else if (sidebarOpen || state.view === 'album') activeKey = 'albums';
    else if (state.view === 'favorites') activeKey = 'pinned';
    else if (state.view === 'all' || state.view === 'recent' || state.view === 'date') activeKey = 'photos';
    $$('.mobile-nav-item', nav).forEach(function (btn) {
      var active = btn.getAttribute('data-mobile-nav') === activeKey;
      btn.classList.toggle('active', active);
      btn.setAttribute('aria-current', active ? 'page' : 'false');
    });
  }

  function updateHeader() {
    var v = effectiveView();
    var titleEl = $('#content-title');
    var subEl = $('#content-sub');
    if (!titleEl) return;
    var title = t('allPhotos');
    if (v === 'search') title = t('resultsFor', { q: state.query });
    else if (v === 'favorites') title = t('favorites');
    else if (v === 'recent') title = t('recent');
    else if (v === 'date') title = t('byDate');
    else if (v === 'album') { var a = currentAlbum(); title = a ? ((a.icon || '📁') + ' ' + albumName(a)) : t('allPhotos'); }
    titleEl.textContent = title;
    var n = state.total;
    subEl.textContent = n > 0 ? (n === 1 ? t('photoCountOne') : t('photoCount', { n: fmtNum(n) })) : '';
    var editBtn = $('#edit-album-btn');
    if (editBtn) editBtn.hidden = !(v === 'album' && currentAlbum());
    updateNavActive();
  }

  function photosQuery(offset) {
    var p = new URLSearchParams();
    var q = (state.query || '').trim();
    if (q) {
      p.set('q', q);
    } else {
      if (state.view === 'album' && state.albumId != null) p.set('album', String(state.albumId));
      if (state.view === 'favorites') p.set('favorites', '1');
      if (state.view === 'recent') p.set('sort', 'added');
    }
    p.set('limit', String(PAGE_SIZE));
    p.set('offset', String(offset || 0));
    return p.toString();
  }

  async function loadPhotos(reset) {
    if (state.loading && !reset) return;
    state.loading = true;
    var seq = ++state.reqSeq;
    if (reset) {
      state.photos = [];
      state.total = 0;
      renderGallerySkeleton();
      updateHeader();
    }
    var moreBtn = $('#load-more');
    if (moreBtn) moreBtn.hidden = true;
    try {
      var data = await api('/api/photos?' + photosQuery(reset ? 0 : state.photos.length));
      if (seq !== state.reqSeq) return;
      var incoming = data.photos || [];
      state.total = typeof data.total === 'number' ? data.total : incoming.length;
      applyMonthMeta(data);
      state.photos = reset ? incoming : state.photos.concat(incoming);
      state.loading = false;
      renderGallery();
    } catch (err) {
      if (seq !== state.reqSeq) return;
      state.loading = false;
      if (err.status === 401) { showLogin(); return; }
      state.photos = [];
      renderGalleryError(err.message);
    }
  }

  function setView(view, albumId) {
    state.view = view;
    state.albumId = view === 'album' ? albumId : null;
    if (state.query) {
      state.query = '';
      var si = $('#search-input'); if (si) si.value = '';
      var sc = $('#search-clear'); if (sc) sc.hidden = true;
    }
    closeSidebar();
    updateHeader();
    loadPhotos(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  // -------------------------------------------------------------------------
  // Gallery rendering
  // -------------------------------------------------------------------------
  function isImage(p) {
    return /^image\//i.test(p.mimeType || '') || /\.(png|jpe?g|gif|webp|bmp|avif|svg|heic|heif|tiff?)$/i.test(p.filename || '');
  }
  // Photos every browser can render directly (JPEG/PNG/WebP/GIF/AVIF/SVG).
  // HEIC/HEIF and TIFF are decoded by Safari only, so they must never be preferred for the 3D deck previews.
  function isBrowserSafeImage(p) {
    if (!isImage(p)) return false;
    var mime = String(p.mimeType || '').toLowerCase();
    var name = String(p.filename || '');
    if (HEIC_MIME_RE.test(mime) || TIFF_MIME_RE.test(mime)) return false;
    if (/\.(heic|heif|tiff?)$/i.test(name)) return false;
    return true;
  }
  function extLabel(p) {
    var m = /\.([a-z0-9]{2,5})$/i.exec(p.filename || '');
    return m ? m[1].toUpperCase() : 'FILE';
  }

  function renderGallerySkeleton() {
    var gallery = $('#gallery');
    if (!gallery) return;
    gallery.className = 'gallery layout-' + state.layout;
    var heights = [150, 210, 180, 240, 160, 200, 170, 220, 190, 150, 230, 170];
    var html = '<div class="skeleton-grid">';
    for (var i = 0; i < 8; i++) html += '<div class="skel" style="height:' + heights[i % heights.length] + 'px"></div>';
    html += '</div>';
    gallery.innerHTML = html;
  }

  function renderGalleryError(message) {
    var gallery = $('#gallery');
    if (!gallery) return;
    gallery.className = 'gallery layout-' + state.layout;
    gallery.innerHTML = '<div class="empty-state"><div class="empty-orb"><svg class="ico"><use href="#i-cloud"/></svg></div>' +
      '<div class="empty-title">' + esc(t('emptyTitle')) + '</div>' +
      '<div class="empty-text">' + esc(message || '') + '</div></div>';
  }

  function emptyState(icon, title, text) {
    return '<div class="empty-state">' +
      '<div class="empty-orb"><svg class="ico"><use href="#' + icon + '"/></svg></div>' +
      '<div class="empty-title">' + esc(title) + '</div>' +
      '<div class="empty-text">' + esc(text) + '</div>' +
      '<button class="btn btn-primary" type="button" data-action="open-upload"><svg class="ico"><use href="#i-upload"/></svg><span>' + esc(t('upload')) + '</span></button>' +
      '</div>';
  }

  function cardChip(p) {
    var parts = [];
    if (p.albumId != null) {
      var a = state.albums.filter(function (x) { return x.id === p.albumId; })[0];
      if (a) parts.push(esc((a.icon || '📁') + ' ' + albumName(a)));
    }
    if (p.tags && p.tags.length) {
      var tag = esc(p.tags[0]) + (p.tags.length > 1 ? ' +' + (p.tags.length - 1) : '');
      parts.push('<span class="tag-token" dir="ltr" style="unicode-bidi:isolate;direction:ltr">#' + tag + '</span>');
    }
    return parts.join(' · ');
  }

  function photoCardHtml(p, extraClass) {
    var chip = cardChip(p);
    var image = isImage(p);
    var media;
    if (image) {
      media = '<img src="/api/photos/' + p.id + '/file?thumb=2" alt="' + esc(p.filename) + '" loading="lazy" decoding="async">';
    } else {
      media = '<div class="doc-tile"><svg class="ico"><use href="#i-folder"/></svg><span>' + esc(extLabel(p)) + '</span></div>';
    }
    return '<article class="card' + (extraClass ? ' ' + extraClass : '') + '" data-id="' + p.id + '">' +
      '<div class="card-media' + (image ? ' is-loading' : '') + '" data-action="open-photo">' + media +
        '<button class="card-fav' + (p.isFavorite ? ' active' : '') + '" type="button" data-action="toggle-fav" title="' + esc(t('favorite')) + '">' +
          '<svg class="ico ico-outline"><use href="#i-heart"/></svg><svg class="ico ico-fill"><use href="#i-heart-fill"/></svg>' +
        '</button>' +
        '<button class="card-move" type="button" data-action="quick-move" title="' + esc(t('moveToAlbum')) + '" aria-label="' + esc(t('moveToAlbum')) + '">' +
          '<svg class="ico"><use href="#i-folder"/></svg>' +
        '</button>' +
      '</div>' +
      '<div class="card-body" data-action="open-photo">' +
        '<div class="card-date">' + esc(formatShortDate(p)) + '</div>' +
        (chip ? '<div class="card-chip">' + chip + '</div>' : '') +
        (p.caption ? '<div class="card-caption">' + esc(p.caption) + '</div>' : '') +
      '</div>' +
    '</article>';
  }

  // -------------------------------------------------------------------------
  // Month labels + pinned months (stored in D1 settings: month_labels / pinned_months)
  // -------------------------------------------------------------------------
  function applyMonthMeta(data) {
    if (!data || typeof data !== 'object') return;
    if (data.monthLabels && typeof data.monthLabels === 'object' && !Array.isArray(data.monthLabels)) {
      var clean = {};
      Object.keys(data.monthLabels).forEach(function (k) {
        if (/^\d{4}-\d{2}$/.test(k) && typeof data.monthLabels[k] === 'string' && data.monthLabels[k].trim()) {
          clean[k] = String(data.monthLabels[k]).trim().slice(0, 60);
        }
      });
      state.monthLabels = clean;
    }
    if (Array.isArray(data.pinnedMonths)) {
      var pinned = [];
      data.pinnedMonths.forEach(function (m) {
        if (/^\d{4}-\d{2}$/.test(String(m)) && pinned.indexOf(String(m)) === -1) pinned.push(String(m));
      });
      state.pinnedMonths = pinned;
    }
  }

  function monthLabelFor(key) {
    var v = state.monthLabels && state.monthLabels[key];
    return typeof v === 'string' ? v : '';
  }

  function isMonthPinned(key) {
    return !!(state.pinnedMonths && state.pinnedMonths.indexOf(key) !== -1);
  }

  function deckMediaHtml(p) {
    if (isImage(p)) {
      // alt is intentionally empty: if the thumbnail fails, CSS swaps in the frosted photo-icon fallback
      // instead of raw browser alt text across the glass card.
      return '<img src="/api/photos/' + p.id + '/file?thumb=2" alt="" loading="eager" decoding="async" aria-hidden="true">' +
        '<span class="deck-fallback" aria-hidden="true"><svg class="ico"><use href="#i-image"/></svg></span>';
    }
    return '<span class="deck-doc"><svg class="ico"><use href="#i-folder"/></svg><span>' + esc(extLabel(p)) + '</span></span>';
  }

  function albumDeckPicks(a) {
    var list = (a && Array.isArray(a.previews)) ? a.previews : [];
    var safe = list.filter(isBrowserSafeImage);
    var images = list.filter(isImage);
    return (safe.length ? safe : (images.length ? images : list)).filter(isImage).slice(0, 3);
  }

  function albumDeckHtml(a) {
    var picks = albumDeckPicks(a);
    var pinned = isAlbumPinned(a.id);
    var isCurrent = !state.query && state.view === 'album' && state.albumId === a.id;
    var count = a.count || 0;
    var countText = count === 1 ? t('photoCountOne') : t('photoCount', { n: fmtNum(count) });
    var emoji = a.icon || '📁';
    var name = albumName(a);
    var stack = '';
    if (picks[2]) {
      stack += '<span class="deck-card deck-left">' + deckMediaHtml(picks[1]) + '</span>';
      stack += '<span class="deck-card deck-right">' + deckMediaHtml(picks[2]) + '</span>';
    } else if (picks[1]) {
      stack += '<span class="deck-card deck-left">' + deckMediaHtml(picks[1]) + '</span>';
    }
    if (picks[0]) {
      stack += '<span class="deck-card deck-front">' + deckMediaHtml(picks[0]) + '</span>';
    } else {
      stack += '<span class="deck-card deck-front deck-empty"><span class="deck-empty-emoji" aria-hidden="true">' + esc(emoji) + '</span></span>';
    }
    var pinLabel = t(pinned ? 'unpinAlbum' : 'pinAlbum');
    var aria = t('albumDeckOpen', { name: name }) + ' · ' + countText;
    var badge = picks.length ? '<span class="deck-emoji-badge" aria-hidden="true">' + esc(emoji) + '</span>' : '';
    return '<div class="deck-item album-deck-item' + (pinned ? ' is-pinned' : '') + (isCurrent ? ' is-current' : '') + '" data-album-deck="' + a.id + '">' +
      '<span class="deck-node-wrap"><span class="deck-node"></span></span>' +
      '<button class="album-deck-main" type="button" data-action="open-album" data-album="' + a.id + '" aria-label="' + esc(aria) + '" title="' + esc(aria) + '">' +
        '<span class="deck-stack has-' + (picks.length || 1) + '">' + badge + stack + '</span>' +
        '<span class="deck-label">' +
          '<span class="deck-month"><span class="deck-month-name" dir="auto">' + esc(name) + '</span></span>' +
          '<span class="deck-pills">' +
            '<span class="deck-count-pill">' + esc(countText) + '</span>' +
          '</span>' +
        '</span>' +
      '</button>' +
      '<span class="album-deck-tools">' +
        '<button class="deck-tool-btn deck-pin-btn' + (pinned ? ' active' : '') + '" type="button" data-action="toggle-album-pin" data-album="' + a.id + '" aria-pressed="' + (pinned ? 'true' : 'false') + '" title="' + esc(pinLabel) + '" aria-label="' + esc(pinLabel) + '"><svg class="ico"><use href="#i-pin"/></svg></button>' +
        '<button class="deck-tool-btn" type="button" data-action="edit-album" data-album="' + a.id + '" title="' + esc(t('editAlbumTitle')) + '" aria-label="' + esc(t('editAlbumTitle')) + '"><svg class="ico"><use href="#i-pencil"/></svg></button>' +
      '</span>' +
    '</div>';
  }

  function albumDeckTabHtml() {
    var ordered = albumsForDeck();
    var cards = ordered.map(albumDeckHtml).join('');
    cards += '<div class="deck-item deck-new-item">' +
      '<span class="deck-node-wrap"><span class="deck-node"></span></span>' +
      '<button class="deck-new-btn" type="button" data-action="new-album" aria-label="' + esc(t('newAlbum')) + '" title="' + esc(t('newAlbum')) + '">' +
        '<span class="deck-stack has-1"><span class="deck-card deck-front deck-new-card"><svg class="ico"><use href="#i-plus"/></svg></span></span>' +
        '<span class="deck-label"><span class="deck-month">' + esc(t('newAlbum')) + '</span></span>' +
      '</button>' +
    '</div>';
    return cards;
  }

  function timelineDeckHtml(groups) {
    var monthCards = '';
    groups.forEach(function (g) {
      if (!g || !g.key || g.isDay) return;
      var safe = g.photos.filter(isBrowserSafeImage);
      var images = g.photos.filter(isImage);
      var picks = (safe.length ? safe : (images.length ? images : g.photos)).slice(0, 3);
      if (!picks.length) return;
      var pinned = isMonthPinned(g.key);
      var custom = monthLabelFor(g.key);
      var countText = g.photos.length === 1 ? t('photoCountOne') : t('photoCount', { n: fmtNum(g.photos.length) });
      var stack = '';
      if (picks[2]) {
        stack += '<span class="deck-card deck-left">' + deckMediaHtml(picks[1]) + '</span>';
        stack += '<span class="deck-card deck-right">' + deckMediaHtml(picks[2]) + '</span>';
      } else if (picks[1]) {
        stack += '<span class="deck-card deck-left">' + deckMediaHtml(picks[1]) + '</span>';
      }
      stack += '<span class="deck-card deck-front">' + deckMediaHtml(picks[0]) + '</span>';
      var tagHtml = '';
      if (custom) {
        tagHtml = '<span class="deck-tag' + (pinned ? ' pinned' : '') + '"><svg class="ico"><use href="#' + (pinned ? 'i-pin' : 'i-tag') + '"/></svg><span dir="auto">' + esc(custom) + '</span></span>';
      } else if (pinned) {
        tagHtml = '<span class="deck-tag pinned"><svg class="ico"><use href="#i-pin"/></svg><span>' + esc(t('pinned')) + '</span></span>';
      }
      var aria = t('deckJump', { month: g.label }) + ' · ' + countText;
      monthCards += '<button class="deck-item' + (pinned ? ' is-pinned' : '') + '" type="button" data-action="scroll-month" data-month="' + esc(g.key) + '" aria-label="' + esc(aria) + '" title="' + esc(t('deckJump', { month: g.label })) + '">' +
        '<span class="deck-node-wrap"><span class="deck-node"></span></span>' +
        '<span class="deck-stack has-' + picks.length + '">' + stack + '</span>' +
        '<span class="deck-label">' +
          '<span class="deck-month">' + esc(g.label) + '</span>' +
          '<span class="deck-pills">' + tagHtml + '<span class="deck-count-pill">' + esc(countText) + '</span></span>' +
        '</span>' +
      '</button>';
    });
    var hasMonths = !!monthCards;
    var tab = state.deckTab === 'albums' ? 'albums' : 'months';
    if (tab === 'months' && !hasMonths) tab = 'albums';
    var isAlbums = tab === 'albums';
    var cards = isAlbums ? albumDeckTabHtml() : monthCards;
    if (!cards) return '';
    var kicker = isAlbums ? t('albumsDeckKicker') : t('timelineKicker');
    var hint = isAlbums ? t('albumsDeckHint') : t('timelineHint');
    var tabsHtml = '<div class="deck-tabs" role="tablist" aria-label="' + esc(t('deckTabsLabel')) + '">' +
      '<button class="deck-tab' + (!isAlbums ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (!isAlbums ? 'true' : 'false') + '" data-action="deck-tab" data-tab="months">' + esc(t('deckTabMonths')) + '</button>' +
      '<button class="deck-tab' + (isAlbums ? ' active' : '') + '" type="button" role="tab" aria-selected="' + (isAlbums ? 'true' : 'false') + '" data-action="deck-tab" data-tab="albums">' + esc(t('deckTabAlbums')) + '<span class="deck-tab-count">' + esc(fmtNum(albumsForDeck().length)) + '</span></button>' +
    '</div>';
    return '<section class="timeline-deck' + (isAlbums ? ' is-albums-tab' : '') + '" aria-label="' + esc(kicker) + '">' +
      '<div class="timeline-head">' +
        '<div class="timeline-head-main"><span class="timeline-kicker">' + esc(kicker) + '</span><span class="timeline-hint">' + esc(hint) + '</span></div>' +
        tabsHtml +
      '</div>' +
      '<div class="timeline-scroll"><div class="timeline-track"><span class="timeline-rail" aria-hidden="true"></span>' + cards + '</div></div>' +
    '</section>';
  }

  function scrollToMonth(month) {
    if (!month) return;
    var sec = document.getElementById('month-' + month);
    if (!sec) return;
    sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
    sec.classList.remove('month-flash');
    void sec.offsetWidth;
    sec.classList.add('month-flash');
    clearTimeout(sec._flashTimer);
    sec._flashTimer = setTimeout(function () { sec.classList.remove('month-flash'); }, 1800);
  }

  function monthHeadHtml(g) {
    if (!g.label) return '';
    if (g.isDay) return '<h2 class="month-title">' + esc(g.label) + '</h2>';
    var custom = monthLabelFor(g.key);
    var pinned = isMonthPinned(g.key);
    var editLabel = esc(t('editMonthLabel'));
    var pinLabel = esc(t(pinned ? 'unpinMonth' : 'pinMonth'));
    return '<div class="month-head' + (pinned ? ' is-pinned' : '') + '" data-month="' + esc(g.key) + '">' +
      '<h2 class="month-title">' + esc(g.label) + '</h2>' +
      (custom ? '<span class="month-tag" title="' + esc(t('monthLabelTag')) + '"><svg class="ico"><use href="#i-tag"/></svg><span dir="auto">' + esc(custom) + '</span></span>' : '') +
      (pinned ? '<span class="month-pinned-pill"><svg class="ico"><use href="#i-pin"/></svg><span>' + esc(t('pinned')) + '</span></span>' : '') +
      '<button class="month-edit-btn" type="button" data-action="edit-month-label" data-month="' + esc(g.key) + '" title="' + editLabel + '" aria-label="' + editLabel + '"><svg class="ico"><use href="#i-tag"/></svg></button>' +
      '<button class="month-pin-btn' + (pinned ? ' active' : '') + '" type="button" data-action="toggle-month-pin" data-month="' + esc(g.key) + '" aria-pressed="' + (pinned ? 'true' : 'false') + '" title="' + pinLabel + '" aria-label="' + pinLabel + '"><svg class="ico"><use href="#i-pin"/></svg></button>' +
      '<span class="month-label-editor" hidden>' +
        '<input class="month-label-input" type="text" maxlength="60" autocomplete="off" dir="auto" value="' + esc(custom) + '" placeholder="' + esc(t('monthLabelPlaceholder')) + '" aria-label="' + editLabel + '">' +
        '<button class="month-label-save" type="button" data-action="save-month-label" title="' + esc(t('save')) + '" aria-label="' + esc(t('save')) + '"><svg class="ico"><use href="#i-check"/></svg></button>' +
        '<button class="month-label-cancel" type="button" data-action="cancel-month-label" title="' + esc(t('cancel')) + '" aria-label="' + esc(t('cancel')) + '"><svg class="ico"><use href="#i-close"/></svg></button>' +
      '</span>' +
    '</div>';
  }

  function openMonthLabelEditor(btn) {
    var head = btn && btn.closest ? btn.closest('.month-head') : null;
    if (!head) return;
    var editor = head.querySelector('.month-label-editor');
    var input = head.querySelector('.month-label-input');
    if (!editor || !input) return;
    head.classList.add('is-editing');
    editor.hidden = false;
    input.value = monthLabelFor(head.getAttribute('data-month'));
    setTimeout(function () { input.focus(); input.select(); }, 20);
  }

  function closeMonthLabelEditor(head) {
    if (!head) return;
    head.classList.remove('is-editing');
    var editor = head.querySelector('.month-label-editor');
    if (editor) editor.hidden = true;
    var input = head.querySelector('.month-label-input');
    if (input) input.disabled = false;
  }

  async function saveMonthLabel(head) {
    if (!head) return;
    var month = head.getAttribute('data-month');
    var input = head.querySelector('.month-label-input');
    if (!month || !input || input.disabled) return;
    var label = input.value.trim().replace(/\s+/g, ' ').slice(0, 60);
    var prev = monthLabelFor(month);
    if (label === prev) { closeMonthLabelEditor(head); return; }
    input.disabled = true;
    try {
      var res = await api('/api/month-label', { method: 'POST', body: { month: month, label: label } });
      if (res && res.monthLabels && typeof res.monthLabels === 'object') {
        state.monthLabels = res.monthLabels;
      } else if (label) {
        state.monthLabels[month] = label;
      } else {
        delete state.monthLabels[month];
      }
      if (res && Array.isArray(res.pinnedMonths)) state.pinnedMonths = res.pinnedMonths;
      renderGallery();
      toast(t(label ? 'monthLabelSaved' : 'monthLabelCleared'), 'ok');
    } catch (err) {
      input.disabled = false;
      toast(err.message, 'err');
      input.focus();
    }
  }

  async function toggleMonthPin(btn) {
    var month = btn ? btn.getAttribute('data-month') : '';
    if (!month || btn.disabled) return;
    var next = !isMonthPinned(month);
    btn.disabled = true;
    try {
      var res = await api('/api/month-pin', { method: 'POST', body: { month: month, pinned: next } });
      if (res && Array.isArray(res.pinnedMonths)) {
        state.pinnedMonths = res.pinnedMonths;
      } else if (next) {
        if (!isMonthPinned(month)) state.pinnedMonths.push(month);
      } else {
        state.pinnedMonths = state.pinnedMonths.filter(function (m) { return m !== month; });
      }
      if (res && res.monthLabels && typeof res.monthLabels === 'object') state.monthLabels = res.monthLabels;
      renderGallery();
      toast(t(next ? 'monthPinned' : 'monthUnpinned'), 'ok');
    } catch (err) {
      btn.disabled = false;
      toast(err.message, 'err');
    }
  }

  function groupPhotos(photos) {
    var v = effectiveView();
    if (v === 'recent') return [{ key: '', label: '', photos: photos }];
    var map = {};
    var order = [];
    photos.forEach(function (p) {
      var k = dateKey(p);
      if (v !== 'date') k = k.slice(0, 7);
      if (!map[k]) { map[k] = []; order.push(k); }
      map[k].push(p);
    });
    var groups = order.map(function (k) {
      var isDay = v === 'date';
      return { key: k, isDay: isDay, label: isDay ? formatDayLabel(k) : formatMonthLabel(k), photos: map[k] };
    });
    if (v !== 'date') {
      // Pinned months always float to the top (newest first), then the rest newest first.
      groups.sort(function (a, b) {
        var pa = isMonthPinned(a.key) ? 0 : 1;
        var pb = isMonthPinned(b.key) ? 0 : 1;
        if (pa !== pb) return pa - pb;
        if (a.key === b.key) return 0;
        return a.key < b.key ? 1 : -1;
      });
    }
    return groups;
  }

  function renderGallery() {
    var gallery = $('#gallery');
    if (!gallery) return;
    var v = effectiveView();
    gallery.className = 'gallery layout-' + state.layout;
    updateHeader();
    if (!state.photos.length) {
      var html;
      if (v === 'search') html = emptyState('i-search', t('emptySearchTitle'), t('emptySearchText', { q: state.query }));
      else if (v === 'favorites') html = emptyState('i-heart', t('emptyFavTitle'), t('emptyFavText'));
      else if (v === 'album') html = emptyState('i-folder', t('emptyAlbumTitle'), t('emptyAlbumText'));
      else html = emptyState('i-image', t('emptyTitle'), t('emptyText'));
      gallery.innerHTML = html;
      var lm = $('#load-more'); if (lm) lm.hidden = true;
      return;
    }
    var groups = groupPhotos(state.photos);
    var monthly = v !== 'recent' && v !== 'date' && v !== 'search' && v !== 'album' && !state.query;
    var out = monthly ? timelineDeckHtml(groups) : '';
    if (v === 'album' && !state.query) {
      out = '<div class="album-back-bar" style="margin:0 0 12px 0"><button class="btn-pill ghost" type="button" data-action="back-all-albums" style="display:inline-flex;align-items:center;gap:6px;padding:7px 14px;border-radius:999px;font-weight:600;font-size:13px;border:1px solid var(--border);background:var(--glass);color:var(--text);cursor:pointer;backdrop-filter:blur(12px)">' +
        (state.lang === 'fa' ? '→ همه آلبوم‌ها' : '← All Albums') +
      '</button></div>' + out;
    }
    groups.forEach(function (g) {
      var n = g.photos.length;
      var rem = n % 4;
      var cls = 'month-section' + (g.isDay ? '' : (isMonthPinned(g.key) ? ' pinned' : '')) + (g.key && !g.isDay ? ' count-' + n + (rem ? ' rem-' + rem : '') : '');
      var attrs = g.key ? ' id="month-' + esc(g.key) + '" data-month-section="' + esc(g.key) + '"' : '';
      out += '<section class="' + cls + '"' + attrs + '>';
      out += monthHeadHtml(g);
      // Editorial rhythm on phones: a wide 4:3 hero leads the month (3+ photos), and an odd tail
      // after the hero gets a wide closer too - every other card stays a balanced 4:5 tile.
      var featured = {};
      if (n >= 3) featured[0] = true;
      if (n >= 4 && n % 2 === 0) featured[n - 1] = true;
      out += '<div class="masonry">' + g.photos.map(function (p, idx) {
        return photoCardHtml(p, featured[idx] ? 'is-featured' : '');
      }).join('') + '</div></section>';
    });
    gallery.innerHTML = out;
    markLoadedMedia(gallery);
    var more = $('#load-more');
    if (more) more.hidden = !(state.photos.length < state.total);
  }

  // Image loading states: shimmer while loading -> fade in on load -> retry tile if it still fails
  function markLoadedMedia(root) {
    if (!root) return;
    $$('.card-media.is-loading img', root).forEach(function (img) {
      if (img.complete && img.naturalWidth > 0) markMediaLoaded(img);
    });
    $$('.deck-card img', root).forEach(function (img) {
      if (img.complete && img.naturalWidth > 0 && img.closest) {
        img.closest('.deck-card').classList.add('is-loaded');
      } else if (img.complete && img.naturalWidth === 0 && img.closest) {
        img.closest('.deck-card').classList.add('is-error', 'is-broken');
      }
    });
  }

  function markMediaLoaded(img) {
    var media = img && img.closest ? img.closest('.card-media') : null;
    if (media) { media.classList.remove('is-loading'); media.classList.add('is-loaded'); }
  }

  function markMediaBroken(img, card) {
    var media = img.closest ? img.closest('.card-media') : null;
    img.classList.add('broken');
    if (!media) return;
    media.classList.remove('is-loading', 'is-loaded');
    media.classList.add('is-broken');
    if (media.querySelector('.card-media-fallback')) return;
    var fb = document.createElement('div');
    fb.className = 'card-media-fallback';
    fb.innerHTML = '<svg class="ico"><use href="#i-image"/></svg><span>' + esc(t('imageLoadError')) + '</span>' +
      '<button class="card-media-retry" type="button" data-action="retry-image"><svg class="ico"><use href="#i-refresh"/></svg><span>' + esc(t('retry')) + '</span></button>';
    media.appendChild(fb);
  }

  function retryCardImage(btn) {
    var card = btn && btn.closest ? btn.closest('.card') : null;
    if (!card) return;
    var media = card.querySelector('.card-media');
    var img = card.querySelector('.card-media img');
    if (!media || !img) return;
    img.classList.remove('broken');
    img.setAttribute('data-retry', '0');
    media.classList.remove('is-broken');
    media.classList.add('is-loading');
    var fb = media.querySelector('.card-media-fallback');
    if (fb) fb.remove();
    img.src = '/api/photos/' + card.getAttribute('data-id') + '/file?thumb=2&r=' + Date.now();
  }

  function findPhoto(id) {
    id = Number(id);
    for (var i = 0; i < state.photos.length; i++) if (state.photos[i].id === id) return state.photos[i];
    for (var j = 0; j < state.lightboxList.length; j++) if (state.lightboxList[j].id === id) return state.lightboxList[j];
    return null;
  }

  function mergePhoto(updated) {
    if (!updated) return;
    var target = findPhoto(updated.id);
    if (target) Object.assign(target, updated);
    var inList = state.lightboxList.filter(function (x) { return x.id === updated.id; })[0];
    if (inList && inList !== target) Object.assign(inList, updated);
    // If we are viewing an album and the photo was moved out of it, drop it from the visible grid.
    if (!state.query && state.view === 'album' && state.albumId != null && updated.albumId !== state.albumId) {
      state.photos = state.photos.filter(function (x) { return x.id !== updated.id; });
      state.total = Math.max(0, state.total - 1);
    }
    // If we are viewing favorites and it was un-favorited, drop it.
    if (!state.query && state.view === 'favorites' && !updated.isFavorite) {
      state.photos = state.photos.filter(function (x) { return x.id !== updated.id; });
      state.total = Math.max(0, state.total - 1);
    }
  }

  async function toggleFavorite(photoId) {
    var p = findPhoto(photoId);
    if (!p) return;
    var next = !p.isFavorite;
    p.isFavorite = next;
    var inLb = state.lightboxList.filter(function (x) { return x.id === p.id; })[0];
    if (inLb) inLb.isFavorite = next;
    if (!$('#lightbox').hidden && state.lightboxList[state.lightboxIndex] && state.lightboxList[state.lightboxIndex].id === p.id) updateLightboxFav();
    if (next === false && !state.query && state.view === 'favorites') {
      state.photos = state.photos.filter(function (x) { return x.id !== p.id; });
      state.total = Math.max(0, state.total - 1);
      state.lightboxList = state.lightboxList.filter(function (x) { return x.id !== p.id; });
      if (!$('#lightbox').hidden) {
        if (!state.lightboxList.length) closeLightbox();
        else {
          if (state.lightboxIndex >= state.lightboxList.length) state.lightboxIndex = state.lightboxList.length - 1;
          renderLightbox();
        }
      }
    }
    renderGallery();
    try {
      var res = await api('/api/photos/' + p.id, { method: 'PATCH', body: { isFavorite: next } });
      mergePhoto(res.photo);
      updateHeader();
      updateLightboxFav();
    } catch (err) {
      p.isFavorite = !next;
      if (inLb) inLb.isFavorite = !next;
      toast(err.message, 'err');
      renderGallery();
      updateLightboxFav();
    }
  }

  function updateLightboxFav() {
    var p = state.lightboxList[state.lightboxIndex];
    var favBtn = $('#lb-fav');
    if (!p || !favBtn) return;
    favBtn.classList.toggle('active', !!p.isFavorite);
    var use = favBtn.querySelector('use');
    if (use) use.setAttribute('href', p.isFavorite ? '#i-heart-fill' : '#i-heart');
  }

  // -------------------------------------------------------------------------
  // Lightbox
  // -------------------------------------------------------------------------
  function openLightbox(id) {
    id = Number(id);
    state.lightboxList = state.photos.slice();
    state.lightboxIndex = -1;
    for (var i = 0; i < state.lightboxList.length; i++) if (state.lightboxList[i].id === id) { state.lightboxIndex = i; break; }
    if (state.lightboxIndex < 0) return;
    var lb = $('#lightbox');
    lb.hidden = false;
    document.body.classList.add('no-scroll');
    $('#lb-info').classList.remove('open');
    renderLightbox();
  }

  function closeLightbox() {
    var lb = $('#lightbox');
    if (!lb || lb.hidden) return;
    lb.hidden = true;
    $('#lb-info').classList.remove('open');
    document.body.classList.remove('no-scroll');
    var stage = $('#lb-stage');
    if (stage) stage.classList.remove('zoomed', 'dragging');
    var img = $('#lb-img');
    if (img) { img.removeAttribute('src'); img.style.transform = ''; img.style.opacity = ''; }
    var doc = $('#lb-doc');
    if (doc) { doc.style.transform = ''; doc.style.opacity = ''; }
    var zoomBtn = $('#lb-zoom');
    if (zoomBtn) zoomBtn.classList.remove('active');
    state.lightboxIndex = -1;
    state.lightboxList = [];
  }

  function formatLightboxMeta(p) {
    var rows = '';
    rows += '<dt>' + esc(t('dateLabel')) + '</dt><dd>' + esc(formatLongDate(p)) + '</dd>';
    rows += '<dt>' + esc(t('sizeLabel')) + '</dt><dd>' + esc(formatBytes(p.sizeBytes)) + '</dd>';
    if (p.width && p.height) rows += '<dt>' + esc(t('dimsLabel')) + '</dt><dd>' + esc(fmtNum(p.width) + ' × ' + fmtNum(p.height)) + '</dd>';
    rows += '<dt>' + esc(t('addedOn')) + '</dt><dd>' + esc(formatDateTime(p.createdAt)) + '</dd>';
    return rows;
  }

  function renderLightbox() {
    var p = state.lightboxList[state.lightboxIndex];
    if (!p) return;
    var img = $('#lb-img');
    var stage = $('#lb-stage');
    stage.classList.remove('zoomed', 'dragging');
    lbSwipeReset(true);
    $('#lb-zoom').classList.remove('active');
    var image = isImage(p);
    img.style.display = image ? '' : 'none';
    if (image) {
      var lbToken = (state._lbToken = (state._lbToken || 0) + 1);
      var isHeicLike = HEIC_MIME_RE.test(String(p.mimeType || '').toLowerCase()) || /\.(heic|heif)$/i.test(String(p.filename || ''));
      var isTiffLike = TIFF_MIME_RE.test(String(p.mimeType || '').toLowerCase()) || /\.tiff?$/i.test(String(p.filename || ''));
      state._lbPreviewCache = state._lbPreviewCache || {};
      img.onerror = null;
      img.onload = function () { img.style.opacity = ''; };
      if (state._lbPreviewCache[p.id]) {
        img.src = state._lbPreviewCache[p.id];
        img.alt = p.filename;
      } else {
        img.onerror = function () {
          if (state._lbToken !== lbToken) return;
          if (!isHeicLike && !isTiffLike) return;
          img.onerror = null;
          img.style.opacity = '0.35';
          var rawUrl = '/api/photos/' + p.id + '/file';
          fetch(rawUrl, { credentials: 'same-origin' })
            .then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.blob(); })
            .then(function (blob) { return isHeicLike ? decodeHeicWithLibrary(blob) : decodeTiffWithLibrary(blob); })
            .then(function (res) {
              if (!res || !res.blob) throw new Error('Decode failed');
              var objUrl = URL.createObjectURL(res.blob);
              state._lbPreviewCache[p.id] = objUrl;
              if (state._lbToken === lbToken) {
                img.src = objUrl;
                img.style.opacity = '';
              }
            })
            .catch(function () {
              if (state._lbToken === lbToken) img.style.opacity = '';
            });
        };
        img.src = '/api/photos/' + p.id + '/file';
        img.alt = p.filename;
      }
    }
    var docPanel = $('#lb-doc');
    if (!docPanel) {
      docPanel = document.createElement('div');
      docPanel.id = 'lb-doc';
      docPanel.className = 'lb-doc';
      stage.appendChild(docPanel);
    }
    docPanel.hidden = image;
    if (!image) {
      docPanel.innerHTML = '<div class="doc-tile lb-doc-tile"><svg class="ico"><use href="#i-folder"/></svg><span>' + esc(extLabel(p)) + '</span></div>' +
        '<div class="lb-doc-name">' + esc(p.filename) + '</div>' +
        '<a class="btn btn-primary" href="/api/photos/' + p.id + '/file?dl=1"><svg class="ico"><use href="#i-download"/></svg><span>' + esc(t('download')) + '</span></a>';
    }
    $('#lb-title').textContent = p.filename;
    $('#lb-counter').textContent = fmtNum(state.lightboxIndex + 1) + ' ' + t('of') + ' ' + fmtNum(state.lightboxList.length);
    updateLightboxFav();
    var dl = $('#lb-download');
    dl.setAttribute('href', '/api/photos/' + p.id + '/file?dl=1');
    dl.setAttribute('download', p.filename);
    var sel = $('#lb-album');
    fillAlbumSelect(sel, p.albumId == null ? null : p.albumId, true, t('noAlbum'));
    var moveStatus = $('#lb-move-status');
    if (moveStatus) moveStatus.hidden = true;
    $('#lb-tags').value = (p.tags || []).join(', ');
    $('#lb-caption').value = p.caption || '';
    $('#lb-meta').innerHTML = formatLightboxMeta(p);
    $('#lb-prev').disabled = state.lightboxIndex <= 0;
    $('#lb-next').disabled = state.lightboxIndex >= state.lightboxList.length - 1;
  }

  function lightboxNav(delta) {
    var next = state.lightboxIndex + delta;
    if (next < 0 || next >= state.lightboxList.length) return;
    state.lightboxIndex = next;
    renderLightbox();
  }

  function toggleZoom() {
    var p = state.lightboxList[state.lightboxIndex];
    if (!p || !isImage(p)) return;
    var stage = $('#lb-stage');
    var on = stage.classList.toggle('zoomed');
    $('#lb-zoom').classList.toggle('active', on);
  }

  // -------------------------------------------------------------------------
  // Lightbox touch gestures (iPhone): swipe down to close when not zoomed in
  // -------------------------------------------------------------------------
  var lbSwipe = { active: false, startX: 0, startY: 0, startT: 0, dy: 0, moved: false, suppressClickUntil: 0 };

  function lbSwipeReset() {
    var stage = $('#lb-stage');
    var img = $('#lb-img');
    var doc = $('#lb-doc');
    if (stage) stage.classList.remove('dragging');
    if (img) { img.style.transform = ''; img.style.opacity = ''; }
    if (doc) { doc.style.transform = ''; doc.style.opacity = ''; }
    lbSwipe.dy = 0;
    lbSwipe.moved = false;
  }

  function bindLightboxSwipe() {
    var stage = $('#lb-stage');
    if (!stage) return;

    stage.addEventListener('touchstart', function (e) {
      if ($('#lightbox').hidden) return;
      if (e.touches.length !== 1 || stage.classList.contains('zoomed')) { lbSwipe.active = false; return; }
      if (e.target && e.target.closest && e.target.closest('.lb-nav, .lb-doc a')) { lbSwipe.active = false; return; }
      var pt = e.touches[0];
      lbSwipe.active = true;
      lbSwipe.startX = pt.clientX;
      lbSwipe.startY = pt.clientY;
      lbSwipe.startT = Date.now();
      lbSwipe.dy = 0;
      lbSwipe.moved = false;
    }, { passive: true });

    stage.addEventListener('touchmove', function (e) {
      if (!lbSwipe.active || e.touches.length !== 1) return;
      var pt = e.touches[0];
      var dx = pt.clientX - lbSwipe.startX;
      var d = pt.clientY - lbSwipe.startY;
      // Only a downward, more-vertical-than-horizontal drag pulls the photo down.
      if (d <= 0 || Math.abs(dx) > Math.abs(d)) {
        if (lbSwipe.moved) lbSwipeReset();
        return;
      }
      lbSwipe.dy = d;
      if (d > 6) {
        lbSwipe.moved = true;
        stage.classList.add('dragging');
      }
      if (e.cancelable) e.preventDefault();
      var img = $('#lb-img');
      var doc = $('#lb-doc');
      var k = Math.max(0.6, 1 - d / 1400);
      var tr = 'translateY(' + d + 'px) scale(' + k.toFixed(4) + ')';
      var op = String(Math.max(0.3, 1 - d / 520));
      if (img && img.style.display !== 'none') { img.style.transform = tr; img.style.opacity = op; }
      if (doc && !doc.hidden) { doc.style.transform = tr; doc.style.opacity = op; }
    }, { passive: false });

    function finishSwipe() {
      if (!lbSwipe.active) return;
      lbSwipe.active = false;
      var elapsed = Math.max(1, Date.now() - lbSwipe.startT);
      var velocity = lbSwipe.dy / elapsed;
      var moved = lbSwipe.moved;
      var shouldClose = moved && (lbSwipe.dy > 90 || (lbSwipe.dy > 36 && velocity > 0.55));
      if (moved) lbSwipe.suppressClickUntil = Date.now() + 350;
      lbSwipeReset();
      if (shouldClose) closeLightbox();
    }

    stage.addEventListener('touchend', finishSwipe, { passive: true });
    stage.addEventListener('touchcancel', function () { lbSwipe.active = false; lbSwipeReset(); }, { passive: true });
  }

  async function saveLightboxInfo() {
    var p = state.lightboxList[state.lightboxIndex];
    if (!p) return;
    var btn = $('#lb-save');
    var tags = $('#lb-tags').value.split(',');
    var caption = $('#lb-caption').value;
    setBusy(btn, true);
    try {
      var res = await api('/api/photos/' + p.id, {
        method: 'PATCH',
        body: { tags: tags, caption: caption }
      });
      mergePhoto(res.photo);
      renderLightbox();
      renderGallery();
      loadAlbums().catch(function () { /* ignore */ });
      toast(t('saved'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    } finally {
      setBusy(btn, false);
    }
  }

  // ---------------------------------------------------------------------------
  // Move a photo between albums (1-tap: lightbox picker + card quick-move popover)
  // ---------------------------------------------------------------------------
  async function movePhotoToAlbum(photoId, albumId, source) {
    var p = findPhoto(photoId);
    if (!p) return false;
    var target = (albumId == null || albumId === '') ? null : Number(albumId);
    var prev = p.albumId == null ? null : p.albumId;
    if (prev === target) return true;
    try {
      var res = await api('/api/photos/' + p.id, { method: 'PATCH', body: { albumId: target } });
      mergePhoto(res.photo);
      await loadAlbums();
      var lbOpen = !$('#lightbox').hidden;
      if (lbOpen) {
        var movedOut = !state.query && state.view === 'album' && state.albumId != null && res.photo.albumId !== state.albumId;
        if (movedOut) {
          var idx = -1;
          for (var i = 0; i < state.lightboxList.length; i++) if (state.lightboxList[i].id === res.photo.id) { idx = i; break; }
          if (idx >= 0) state.lightboxList.splice(idx, 1);
          if (!state.lightboxList.length) {
            closeLightbox();
          } else {
            if (state.lightboxIndex >= state.lightboxList.length) state.lightboxIndex = state.lightboxList.length - 1;
            else if (idx >= 0 && idx < state.lightboxIndex) state.lightboxIndex -= 1;
            renderLightbox();
          }
        } else {
          renderLightbox();
        }
      }
      renderGallery();
      var msg = res.photo.albumId == null ? t('removedFromAlbum') : t('movedToAlbum', { album: albumLabelById(res.photo.albumId) });
      toast(msg, 'ok');
      return true;
    } catch (err) {
      p.albumId = prev;
      if (!$('#lightbox').hidden) renderLightbox();
      renderGallery();
      toast(err.message, 'err');
      return false;
    }
  }

  async function onLightboxAlbumChange() {
    var p = state.lightboxList[state.lightboxIndex];
    if (!p) return;
    var sel = $('#lb-album');
    if (!sel) return;
    var target = sel.value === '' ? null : Number(sel.value);
    var cur = p.albumId == null ? null : p.albumId;
    if (cur === target) return;
    sel.disabled = true;
    var status = $('#lb-move-status');
    if (status) status.hidden = false;
    var ok = await movePhotoToAlbum(p.id, target, 'lightbox');
    sel.disabled = false;
    if (status) status.hidden = true;
    if (!ok && !$('#lightbox').hidden) renderLightbox();
  }

  function closeMovePopover() {
    var pop = $('#move-popover');
    if (!pop) return;
    pop.hidden = true;
    pop.style.left = '';
    pop.style.top = '';
    state.movePhotoId = null;
  }

  function openMovePopover(photoId, anchor) {
    var p = findPhoto(photoId);
    var pop = $('#move-popover');
    var list = $('#move-popover-list');
    if (!p || !pop || !list) return;
    state.movePhotoId = p.id;
    var cur = p.albumId == null ? null : p.albumId;
    var html = '<button class="move-option' + (cur == null ? ' is-current' : '') + '" type="button" data-move-album="">' +
      '<span class="move-emoji" aria-hidden="true">🖼️</span>' +
      '<span class="move-name">' + esc(t('uploadNoAlbum')) + '</span>' +
      (cur == null ? '<svg class="ico ico-check"><use href="#i-check"/></svg>' : '') +
    '</button>';
    if (!state.albums.length) html += '<div class="move-empty">' + esc(t('moveNoAlbums')) + '</div>';
    state.albums.forEach(function (a) {
      var isCur = cur === a.id;
      html += '<button class="move-option' + (isCur ? ' is-current' : '') + '" type="button" data-move-album="' + a.id + '">' +
        '<span class="move-emoji" aria-hidden="true">' + esc(a.icon || '📁') + '</span>' +
        '<span class="move-name" dir="auto">' + esc(albumName(a)) + '</span>' +
        '<span class="move-count">' + esc(fmtNum(a.count || 0)) + '</span>' +
        (isCur ? '<svg class="ico ico-check"><use href="#i-check"/></svg>' : '') +
      '</button>';
    });
    list.innerHTML = html;
    pop.hidden = false;
    if (window.innerWidth > 640) {
      var r = anchor && anchor.getBoundingClientRect ? anchor.getBoundingClientRect() : { left: 16, top: 16, bottom: 16 };
      var pw = pop.offsetWidth || 260;
      var ph = pop.offsetHeight || 280;
      var left = Math.min(Math.max(10, r.left), Math.max(10, window.innerWidth - pw - 10));
      var top = r.bottom + 8;
      if (top + ph > window.innerHeight - 10) top = Math.max(10, r.top - ph - 8);
      pop.style.left = left + 'px';
      pop.style.top = top + 'px';
    } else {
      pop.style.left = '';
      pop.style.top = '';
    }
  }

  async function toggleAlbumPin(albumId, btn) {
    var id = Number(albumId);
    if (!id || (btn && btn.disabled)) return;
    var next = !isAlbumPinned(id);
    if (btn) btn.disabled = true;
    try {
      var res = await api('/api/album-pin', { method: 'POST', body: { albumId: id, pinned: next } });
      if (res && Array.isArray(res.pinnedAlbums)) {
        state.pinnedAlbums = res.pinnedAlbums.map(Number).filter(function (x) { return x > 0; });
      } else if (next) {
        if (!isAlbumPinned(id)) state.pinnedAlbums.unshift(id);
      } else {
        state.pinnedAlbums = state.pinnedAlbums.filter(function (x) { return x !== id; });
      }
      renderGallery();
      toast(t(next ? 'albumPinned' : 'albumUnpinned'), 'ok');
    } catch (err) {
      if (btn) btn.disabled = false;
      toast(err.message, 'err');
    }
  }

  async function deleteCurrentPhoto() {
    var p = state.lightboxList[state.lightboxIndex];
    if (!p) return;
    var ok = await askConfirm(t('deleteConfirmTitle'), t('deleteConfirmText'), t('deleteBtn'));
    if (!ok) return;
    try {
      await api('/api/photos/' + p.id, { method: 'DELETE' });
      state.photos = state.photos.filter(function (x) { return x.id !== p.id; });
      state.lightboxList.splice(state.lightboxIndex, 1);
      state.total = Math.max(0, state.total - 1);
      if (!state.lightboxList.length) {
        closeLightbox();
      } else {
        if (state.lightboxIndex >= state.lightboxList.length) state.lightboxIndex = state.lightboxList.length - 1;
        renderLightbox();
      }
      renderGallery();
      loadAlbums().catch(function () { /* ignore */ });
      toast(t('deleted'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  // -------------------------------------------------------------------------
  // Confirm modal
  // -------------------------------------------------------------------------
  function askConfirm(title, text, okLabel) {
    return new Promise(function (resolve) {
      $('#confirm-title').textContent = title;
      $('#confirm-text').textContent = text;
      var ok = $('#confirm-ok');
      btnLabel(ok, okLabel || t('deleteBtn'));
      state.confirmResolver = resolve;
      $('#confirm-modal').hidden = false;
    });
  }
  function resolveConfirm(val) {
    $('#confirm-modal').hidden = true;
    var r = state.confirmResolver;
    state.confirmResolver = null;
    if (r) r(val);
  }

  // -------------------------------------------------------------------------
  // Settings modal
  // -------------------------------------------------------------------------
  function openSettings() {
    var s = state.status || {};
    $('#set-bot').textContent = s.botUsername ? '@' + s.botUsername : '—';
    $('#set-channel').textContent = s.channelTitle ? (s.channelTitle + (s.channelId ? ' · ' + s.channelId : '')) : '—';
    $('#set-version').textContent = 'v' + (s.version || '1.0.0');
    hideResult('#set-test-result');
    hideResult('#set-pw-result');
    hideResult('#set-import-result');
    $('#set-current-pw').value = '';
    $('#set-new-pw').value = '';
    $('#settings-modal').hidden = false;
    closeSidebar();
    updateMobileNav();
  }

  async function testConnection() {
    var btn = $('#set-test');
    var out = $('#set-test-result');
    hideResult(out);
    setBusy(btn, true);
    btnLabel(btn, t('testing'));
    try {
      var res = await api('/api/settings/test', { method: 'POST' });
      if (state.status) {
        state.status.botUsername = res.botUsername;
        state.status.channelTitle = res.channelTitle;
        state.status.channelId = res.channelId || state.status.channelId;
      }
      $('#set-bot').textContent = '@' + res.botUsername;
      if (res.channelTitle) $('#set-channel').textContent = res.channelTitle + (res.channelId ? ' · ' + res.channelId : '');
      var line = t('testOk') + ' — @' + res.botUsername + (res.channelTitle ? ' · ' + res.channelTitle : '');
      var wh = res.webhook;
      if (wh && wh.ok) showResult(out, line + ' · ✓ ' + t('webhookActive'), true);
      else if (wh && !wh.ok) showResult(out, line + ' · ' + t('webhookError', { msg: wh.error || '' }), false);
      else showResult(out, line, true);
    } catch (err) {
      showResult(out, err.message, false);
    } finally {
      setBusy(btn, false);
      btnLabel(btn, t('testConnection'));
    }
  }

  async function changePassword(e) {
    if (e) e.preventDefault();
    var out = $('#set-pw-result');
    hideResult(out);
    var cur = $('#set-current-pw').value;
    var next = $('#set-new-pw').value;
    if (next.length < 8) { showResult(out, t('pwShort'), false); return; }
    var btn = $('#set-password-form button[type="submit"]');
    setBusy(btn, true);
    try {
      await api('/api/settings/password', { method: 'POST', body: { currentPassword: cur, newPassword: next } });
      $('#set-current-pw').value = '';
      $('#set-new-pw').value = '';
      showResult(out, t('passwordUpdated'), true);
    } catch (err) {
      showResult(out, err.message, false);
    } finally {
      setBusy(btn, false);
    }
  }

  async function exportIndex() {
    var btn = $('#set-export');
    setBusy(btn, true);
    try {
      var res = await fetch('/api/export', { credentials: 'same-origin' });
      if (!res.ok) throw new Error('Request failed (' + res.status + ')');
      var data = await res.json();
      var blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'imoments-index-' + new Date().toISOString().slice(0, 10) + '.json';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast(t('exportDone'), 'ok');
    } catch (err) {
      toast(err.message || String(err), 'err');
    } finally {
      setBusy(btn, false);
    }
  }

  async function importIndexFile(file) {
    var out = $('#set-import-result');
    if (!file) return;
    showResult(out, t('importing'), true);
    try {
      var text = await file.text();
      var json = JSON.parse(text);
      var res = await api('/api/import', { method: 'POST', body: json });
      showResult(out, t('importDone', { a: fmtNum(res.albumsImported), p: fmtNum(res.photosImported) }), true);
      await loadAlbums();
      await loadPhotos(true);
    } catch (err) {
      showResult(out, err.message || String(err), false);
    }
  }

  async function lockApp() {
    try { await api('/api/auth/logout', { method: 'POST' }); } catch (e) { /* ignore */ }
    $('#settings-modal').hidden = true;
    $('#album-modal').hidden = true;
    closeLightbox();
    state.photos = [];
    state.albums = [];
    state.total = 0;
    state.query = '';
    state.view = 'all';
    state.albumId = null;
    var si = $('#search-input'); if (si) si.value = '';
    var sc = $('#search-clear'); if (sc) sc.hidden = true;
    state.status = { setupComplete: true, authenticated: false, version: state.status && state.status.version };
    showScreen('screen-login');
    showLogin();
  }

  // -------------------------------------------------------------------------
  // Album modal
  // -------------------------------------------------------------------------
  function renderEmojiRow() {
    var row = $('#album-emoji-row');
    if (!row) return;
    row.innerHTML = EMOJIS.map(function (e) {
      return '<button type="button" class="emoji-btn" data-emoji="' + e + '">' + e + '</button>';
    }).join('');
  }
  function renderSwatchRow() {
    var row = $('#album-swatch-row');
    if (!row) return;
    row.innerHTML = COLORS.map(function (c) {
      return '<button type="button" class="swatch' + (c === state.albumColor ? ' active' : '') + '" data-color="' + c + '" style="background:' + c + '" aria-label="' + c + '"></button>';
    }).join('');
  }

  function closeAlbumModal(returnToUpload) {
    var modal = $('#album-modal');
    if (!modal || modal.hidden) return;
    modal.hidden = true;
    var wasUpload = state.afterAlbumSave === 'upload';
    state.afterAlbumSave = null;
    if (wasUpload && returnToUpload !== false) openUploadModal();
  }

  function openAlbumModal(album) {
    state.editingAlbumId = album ? album.id : null;
    state.albumColor = album && album.color ? album.color : '#0ea5e9';
    $('#album-modal-title').textContent = album ? t('editAlbumTitle') : t('newAlbumTitle');
    $('#album-name').value = album ? album.name : '';
    $('#album-name-fa').value = album ? (album.nameFa || '') : '';
    $('#album-icon').value = album ? (album.icon || '📁') : '📁';
    renderEmojiRow();
    renderSwatchRow();
    hideError('#album-error');
    $('#album-delete').hidden = !album;
    $('#album-modal').hidden = false;
    closeSidebar();
    setTimeout(function () { $('#album-name').focus(); }, 50);
  }

  async function saveAlbum() {
    var name = $('#album-name').value.trim();
    var nameFa = $('#album-name-fa').value.trim();
    var icon = $('#album-icon').value.trim() || '📁';
    var color = state.albumColor || '#0ea5e9';
    var errEl = $('#album-error');
    hideError(errEl);
    if (!name && !nameFa) { setError(errEl, t('albumNameRequired')); return; }
    if (!name) name = nameFa;
    var btn = $('#album-save');
    setBusy(btn, true);
    try {
      var body = { name: name, nameFa: nameFa, icon: icon, color: color };
      var isNew = !state.editingAlbumId;
      var res;
      if (state.editingAlbumId) {
        res = await api('/api/albums/' + state.editingAlbumId, { method: 'PATCH', body: body });
      } else {
        res = await api('/api/albums', { method: 'POST', body: body });
      }
      var savedId = res && res.album ? res.album.id : state.editingAlbumId;
      $('#album-modal').hidden = true;
      var wasUpload = state.afterAlbumSave === 'upload';
      state.afterAlbumSave = null;
      await loadAlbums();
      if (wasUpload) {
        openUploadModal(isNew ? savedId : null);
      } else {
        if (isNew) state.deckTab = 'albums';
        renderGallery();
      }
      toast(t('albumSaved'), 'ok');
    } catch (err) {
      setError(errEl, err.message);
    } finally {
      setBusy(btn, false);
    }
  }

  async function deleteAlbumFromModal() {
    var id = state.editingAlbumId;
    if (!id) return;
    var ok = await askConfirm(t('deleteAlbum'), t('deleteAlbumConfirm'), t('deleteBtn'));
    if (!ok) return;
    try {
      await api('/api/albums/' + id, { method: 'DELETE' });
      if (state.view === 'album' && state.albumId === id) { state.view = 'all'; state.albumId = null; }
      var wasUpload = state.afterAlbumSave === 'upload';
      state.afterAlbumSave = null;
      $('#album-modal').hidden = true;
      await loadAlbums();
      await loadPhotos(true);
      if (wasUpload) openUploadModal(); else renderGallery();
      toast(t('albumDeleted'), 'ok');
    } catch (err) {
      toast(err.message, 'err');
    }
  }

  // -------------------------------------------------------------------------
  // Uploads
  // -------------------------------------------------------------------------
  function fillAlbumSelect(sel, selectedId, includeNone, noneLabel) {
    if (!sel) return;
    var cur = selectedId == null || selectedId === '' ? '' : String(selectedId);
    var opts = '';
    if (includeNone) opts += '<option value="">' + esc(noneLabel || t('noAlbum')) + '</option>';
    state.albums.forEach(function (a) {
      opts += '<option value="' + a.id + '"' + (String(a.id) === cur ? ' selected' : '') + '>' + esc((a.icon || '📁') + ' ' + albumName(a)) + '</option>';
    });
    sel.innerHTML = opts;
    sel.value = cur;
  }

  function openUploadModal(preselectId) {
    var sel = $('#upload-album');
    if (!sel) return;
    var def = preselectId != null ? Number(preselectId) : ((!state.query && state.view === 'album' && state.albumId != null) ? state.albumId : null);
    fillAlbumSelect(sel, def, true, t('uploadNoAlbum'));
    sel.value = def != null ? String(def) : '';
    state.pendingUploadAlbumSet = false;
    $('#upload-modal').hidden = false;
  }

  // -------------------------------------------------------------------------
  // Album prompt — shown every time photos are picked for upload.
  // Pick photos → "+ Create Album" (name + emoji right there) or an existing
  // album / All Photos → the whole selected batch goes into that album.
  // -------------------------------------------------------------------------
  function defaultPromptAlbumId() {
    if (state.pendingUploadAlbumSet) return state.pendingUploadAlbumId;
    if (!state.query && state.view === 'album' && state.albumId != null) return state.albumId;
    return null;
  }

  function renderPromptEmojiRow() {
    var row = $('#prompt-emoji-row');
    if (!row) return;
    row.innerHTML = EMOJIS.map(function (e) {
      var active = e === state.promptIcon;
      return '<button type="button" class="emoji-btn' + (active ? ' active' : '') + '" data-prompt-emoji="' + e + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + e + '</button>';
    }).join('');
  }

  function setPromptIcon(icon) {
    state.promptIcon = icon || '📁';
    var prev = $('#prompt-icon-preview');
    if (prev) prev.textContent = state.promptIcon;
    $$('#prompt-emoji-row [data-prompt-emoji]').forEach(function (b) {
      var active = b.getAttribute('data-prompt-emoji') === state.promptIcon;
      b.classList.toggle('active', active);
      b.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
  }

  function renderPromptExistingSelect(selectedId) {
    var sel = $('#prompt-existing-album');
    if (!sel) return;
    fillAlbumSelect(sel, selectedId, true, t('promptAllPhotos'));
  }

  function updatePromptButton() {
    var btn = $('#prompt-upload');
    if (!btn) return;
    var label = t('promptUploadNew');
    if (state.promptMode === 'existing') {
      var sel = $('#prompt-existing-album');
      label = (sel && sel.value) ? t('promptUploadExisting') : t('promptUploadAll');
    }
    btnLabel(btn, label);
  }

  function refreshUploadPromptText() {
    var modal = $('#upload-prompt');
    if (!modal || modal.hidden) return;
    var n = (state.pendingBatchFiles || []).length;
    var titleEl = $('#upload-prompt-title');
    if (titleEl) titleEl.textContent = n === 1 ? t('promptTitleOne') : t('promptTitle', { n: fmtNum(n) });
    var sel = $('#prompt-existing-album');
    if (sel) fillAlbumSelect(sel, sel.value, true, t('promptAllPhotos'));
    updatePromptButton();
  }

  function setPromptMode(mode) {
    state.promptMode = mode === 'existing' ? 'existing' : 'new';
    var newCard = $('#prompt-new-card');
    var exCard = $('#prompt-existing-card');
    if (newCard) { newCard.classList.toggle('is-active', state.promptMode === 'new'); newCard.setAttribute('aria-checked', state.promptMode === 'new' ? 'true' : 'false'); }
    if (exCard) { exCard.classList.toggle('is-active', state.promptMode === 'existing'); exCard.setAttribute('aria-checked', state.promptMode === 'existing' ? 'true' : 'false'); }
    updatePromptButton();
    if (state.promptMode === 'new') {
      var inp = $('#prompt-album-name');
      if (inp) setTimeout(function () { try { inp.focus(); } catch (e) { /* ignore */ } }, 60);
    }
  }

  function openUploadPrompt(files, preselectAlbumId) {
    var list = Array.prototype.slice.call(files || []);
    if (!list.length) return;
    state.pendingBatchFiles = list;
    state.promptIcon = '📁';
    state.promptBusy = false;
    var inp = $('#prompt-album-name');
    if (inp) inp.value = '';
    hideError('#prompt-error');
    var pre = preselectAlbumId === undefined ? defaultPromptAlbumId() : preselectAlbumId;
    renderPromptEmojiRow();
    renderPromptExistingSelect(pre);
    setPromptIcon(state.promptIcon);
    state.promptMode = 'new';
    $('#upload-modal').hidden = true;
    $('#upload-prompt').hidden = false;
    refreshUploadPromptText();
    setPromptMode('new');
  }

  function closeUploadPrompt(keepFiles) {
    var modal = $('#upload-prompt');
    if (modal) modal.hidden = true;
    state.promptBusy = false;
    if (!keepFiles) {
      state.pendingBatchFiles = [];
      state.promptMode = 'new';
    }
  }

  async function confirmPromptUpload() {
    if (state.promptBusy) return;
    var batch = (state.pendingBatchFiles || []).slice();
    if (!batch.length) { closeUploadPrompt(); return; }
    var errEl = $('#prompt-error');
    hideError(errEl);
    var btn = $('#prompt-upload');
    var albumId = null;
    var albumLabel = '';
    if (state.promptMode === 'new') {
      var name = $('#prompt-album-name').value.replace(/\s+/g, ' ').trim().slice(0, 60);
      if (!name) {
        setError(errEl, t('albumNameRequired'));
        $('#prompt-album-name').focus();
        return;
      }
      state.promptBusy = true;
      setBusy(btn, true);
      btnLabel(btn, t('creatingAlbum'));
      try {
        var isPersianName = /[\u0600-\u06FF]/.test(name);
        var body = { name: name, nameFa: isPersianName ? name : '', icon: state.promptIcon || '📁', color: '#0ea5e9' };
        var res = await api('/api/albums', { method: 'POST', body: body });
        var album = res && res.album ? res.album : null;
        albumId = album ? album.id : null;
        if (albumId == null) throw new Error(t('uploadFailed'));
        albumLabel = albumName(album) || name;
        await loadAlbums();
        toast(t('albumCreated', { album: albumLabel }), 'ok');
      } catch (err) {
        state.promptBusy = false;
        setBusy(btn, false);
        updatePromptButton();
        setError(errEl, err.message || String(err));
        return;
      }
      state.promptBusy = false;
      setBusy(btn, false);
    } else {
      var sel = $('#prompt-existing-album');
      var v = sel ? sel.value : '';
      albumId = v ? Number(v) : null;
      var a = albumId != null ? findAlbumById(albumId) : null;
      albumLabel = a ? albumName(a) : '';
    }
    closeUploadPrompt(true);
    queueFiles(batch, albumId, albumLabel);
  }

  function imageDims(file) {
    return new Promise(function (resolve) {
      if (typeof createImageBitmap === 'function') {
        createImageBitmap(file).then(function (bmp) {
          var d = { width: bmp.width, height: bmp.height };
          if (bmp.close) bmp.close();
          resolve(d);
        }).catch(function () { resolve(null); });
        return;
      }
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { resolve({ width: img.naturalWidth, height: img.naturalHeight }); URL.revokeObjectURL(url); };
      img.onerror = function () { resolve(null); URL.revokeObjectURL(url); };
      img.src = url;
    });
  }

  function xhrUpload(url, formData, onProgress) {
    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      xhr.withCredentials = true;
      xhr.upload.onprogress = function (e) {
        if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
      };
      xhr.onload = function () {
        var data = null;
        try { data = JSON.parse(xhr.responseText); } catch (e2) { data = null; }
        if (xhr.status >= 200 && xhr.status < 300 && data) { resolve(data); return; }
        var msg = (data && data.error) || (data && data.errors && data.errors[0] && data.errors[0].error) || ('Upload failed (HTTP ' + xhr.status + ')');
        var err = new Error(msg);
        err.status = xhr.status;
        reject(err);
      };
      xhr.onerror = function () { reject(new Error(t('networkError'))); };
      xhr.send(formData);
    });
  }

  function renderTray() {
    var tray = $('#upload-tray');
    if (!tray) return;
    if (!state.uploads.length) {
      tray.hidden = true;
      tray.innerHTML = '';
      return;
    }
    tray.hidden = false;
    var html = '<div class="tray-head"><span>' + esc(t('uploadTrayTitle')) + '</span>' +
      '<button class="mini-btn" type="button" id="tray-clear" title="' + esc(t('close')) + '">' +
      '<svg class="ico"><use href="#i-close"/></svg></button></div>';
    state.uploads.forEach(function (u) {
      var label = u.status === 'done' ? '✓ ' + t('uploaded') : (u.status === 'error' ? '✕ ' + t('failed') : (u.status === 'converting' ? t('convertingPhoto') : t('uploading') + ' ' + u.pct + '%'));
      html += '<div class="tray-item ' + u.status + '" data-upload-id="' + u.id + '">' +
        '<div class="tray-name">' + esc(u.name) + '</div>' +
        '<div class="tray-state">' + esc(label) + '</div>' +
        '<div class="tray-bar"><div class="tray-fill" style="width:' + u.pct + '%"></div></div>' +
        (u.error ? '<div class="tray-err">' + esc(u.error) + '</div>' : '') +
      '</div>';
    });
    tray.innerHTML = html;
  }

  function scheduleTrayCleanup() {
    clearTimeout(state.trayTimer);
    var busy = state.uploads.some(function (u) { return u.status === 'uploading' || u.status === 'converting'; });
    if (busy) return;
    state.trayTimer = setTimeout(function () {
      state.uploads = [];
      renderTray();
    }, 8000);
  }

  function photoMatchesView(p) {
    if (state.query) return false;
    if (state.view === 'favorites') return false;
    if (state.view === 'album') return p.albumId === state.albumId;
    return true;
  }

  function resortPhotos() {
    var byAdded = !state.query && state.view === 'recent';
    state.photos.sort(function (a, b) {
      if (byAdded) {
        var ca = String(a.createdAt || ''), cb = String(b.createdAt || '');
        if (ca !== cb) return ca < cb ? 1 : -1;
        return b.id - a.id;
      }
      var da = dateKey(a), db = dateKey(b);
      if (da !== db) return da < db ? 1 : -1;
      return b.id - a.id;
    });
  }

  // -------------------------------------------------------------------------
  // iPhone photo compatibility: HEIC/HEIF & TIFF/TIF -> JPEG on the client
  // -------------------------------------------------------------------------
  // Path A — native browser decode: Safari (iPhone/Mac) decodes HEIC and TIFF natively.
  // Path B — lazy CDN decoders: loaded only when a HEIC/TIFF file is actually uploaded and
  //          the native decode failed (Chrome/Firefox on Windows/Android) — zero bundle bloat.
  function isHeicFile(file) {
    if (!file) return false;
    return HEIC_MIME_RE.test(String(file.type || '').toLowerCase()) || /\.(heic|heif)$/i.test(String(file.name || ''));
  }

  function isTiffFile(file) {
    if (!file) return false;
    return TIFF_MIME_RE.test(String(file.type || '').toLowerCase()) || /\.(tiff?)$/i.test(String(file.name || ''));
  }

  function isConvertiblePhoto(file) {
    return isHeicFile(file) || isTiffFile(file);
  }

  function jpegFilename(name) {
    var n = String(name || 'photo');
    if (/\.(heic|heif|tiff?)$/i.test(n)) return n.replace(/\.(heic|heif|tiff?)$/i, '.jpg');
    if (!/\.[a-z0-9]{2,5}$/i.test(n)) return n + '.jpg';
    return n.replace(/\.[a-z0-9]{2,5}$/i, '.jpg');
  }

  function canvasToJpeg(source, width, height) {
    return new Promise(function (resolve, reject) {
      try {
        if (!width || !height) { reject(new Error('Invalid image dimensions')); return; }
        var scale = Math.min(1, CONVERT_MAX_DIM / Math.max(width, height));
        var cw = Math.max(1, Math.round(width * scale));
        var ch = Math.max(1, Math.round(height * scale));
        var canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        var ctx = canvas.getContext('2d');
        if (!ctx) { reject(new Error('Canvas is not supported')); return; }
        // Flatten transparency onto white — HEIC/TIFF alpha must never turn black in JPEG.
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, cw, ch);
        ctx.drawImage(source, 0, 0, cw, ch);
        canvas.toBlob(function (blob) {
          try { canvas.width = 0; canvas.height = 0; } catch (e) { /* ignore */ }
          if (blob && blob.size > 0) resolve({ blob: blob, width: cw, height: ch });
          else reject(new Error('JPEG encoding failed'));
        }, 'image/jpeg', CONVERT_QUALITY);
      } catch (e) {
        reject(e);
      }
    });
  }

  function loadImageViaObjectUrl(file) {
    return new Promise(function (resolve, reject) {
      var url = URL.createObjectURL(file);
      var img = new Image();
      img.onload = function () { URL.revokeObjectURL(url); resolve(img); };
      img.onerror = function () { URL.revokeObjectURL(url); reject(new Error('Native image decode failed')); };
      img.src = url;
    });
  }

  async function decodeNativeToJpeg(file) {
    if (typeof createImageBitmap === 'function') {
      var bmp = null;
      try { bmp = await createImageBitmap(file); } catch (e) { bmp = null; }
      if (bmp) {
        try {
          var res = await canvasToJpeg(bmp, bmp.width, bmp.height);
          if (bmp.close) bmp.close();
          return res;
        } catch (e2) {
          if (bmp.close) bmp.close();
        }
      }
    }
    try {
      var img = await loadImageViaObjectUrl(file);
      return await canvasToJpeg(img, img.naturalWidth, img.naturalHeight);
    } catch (e3) {
      return null;
    }
  }

  var scriptLoads = {};
  function loadScriptOnce(url) {
    if (!scriptLoads[url]) {
      scriptLoads[url] = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.src = url;
        s.async = true;
        s.onload = function () { resolve(); };
        s.onerror = function () {
          scriptLoads[url] = null;
          reject(new Error('Could not load ' + url));
        };
        document.head.appendChild(s);
      });
    }
    return scriptLoads[url];
  }

  async function jpegResultFromBlob(blob) {
    var dims = null;
    try { dims = await imageDims(blob); } catch (e) { dims = null; }
    return { blob: blob, width: dims ? dims.width : null, height: dims ? dims.height : null };
  }

  var heicLoaderPromise = null;
  function loadHeicLibrary() {
    // heic-to's CSP-safe ES module build (no eval/new Function) — loaded via our own tiny module
    // loader so the strict CSP only needs 'self' + jsDelivr + 'wasm-unsafe-eval'.
    if (typeof window.__imomentsHeicTo === 'function') return Promise.resolve(window.__imomentsHeicTo);
    if (!heicLoaderPromise) {
      heicLoaderPromise = new Promise(function (resolve, reject) {
        var s = document.createElement('script');
        s.type = 'module';
        s.src = HEIC_LOADER;
        s.onload = function () {
          if (typeof window.__imomentsHeicTo === 'function') resolve(window.__imomentsHeicTo);
          else reject(new Error('HEIC converter did not initialize'));
        };
        s.onerror = function () {
          heicLoaderPromise = null;
          reject(new Error('Could not load HEIC converter'));
        };
        document.head.appendChild(s);
      });
    }
    return heicLoaderPromise;
  }

  async function decodeHeicWithLibrary(file) {
    var heicTo = await loadHeicLibrary();
    if (typeof heicTo !== 'function') throw new Error('heic-to is unavailable');
    var blob = await heicTo({ blob: file, type: 'image/jpeg', quality: CONVERT_QUALITY });
    if (!blob || !blob.size) throw new Error('HEIC conversion returned no image');
    return jpegResultFromBlob(blob);
  }

  async function decodeTiffWithLibrary(file) {
    // UTIF needs pako for LZW / Deflate-compressed TIFFs.
    await loadScriptOnce(PAKO_CDN);
    await loadScriptOnce(UTIF_CDN);
    if (!window.UTIF) throw new Error('UTIF is unavailable');
    var buffer = await file.arrayBuffer();
    var ifds = window.UTIF.decode(buffer);
    if (!ifds || !ifds.length) throw new Error('No TIFF pages found');
    var ifd = ifds[0];
    window.UTIF.decodeImage(buffer, ifd);
    var rgba = window.UTIF.toRGBA8(ifd);
    var w = ifd.width; 
    var h = ifd.height;
    if (!w || !h || !rgba || !rgba.length) throw new Error('Could not decode TIFF image');
    var scale = Math.min(1, CONVERT_MAX_DIM / Math.max(w, h));
    var cw = Math.max(1, Math.round(w * scale));
    var ch = Math.max(1, Math.round(h * scale));
    var full = document.createElement('canvas');
    full.width = w;
    full.height = h;
    var fctx = full.getContext('2d');
    if (!fctx) throw new Error('Canvas is not supported');
    var imgData = fctx.createImageData(w, h);
    imgData.data.set(rgba);
    fctx.putImageData(imgData, 0, 0);
    var canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    var ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas is not supported');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, cw, ch);
    ctx.drawImage(full, 0, 0, cw, ch);
    var blob = await new Promise(function (resolve) {
      canvas.toBlob(function (b) { resolve(b); }, 'image/jpeg', CONVERT_QUALITY);
    });
    try { full.width = 0; full.height = 0; canvas.width = 0; canvas.height = 0; } catch (e) { /* ignore */ }
    if (!blob || !blob.size) throw new Error('JPEG encoding failed');
    return { blob: blob, width: cw, height: ch };
  }

  async function convertPhotoToJpeg(file) {
    var nativeRes = await decodeNativeToJpeg(file);
    if (nativeRes && nativeRes.blob) return nativeRes;
    if (isHeicFile(file)) return await decodeHeicWithLibrary(file);
    if (isTiffFile(file)) return await decodeTiffWithLibrary(file);
    return null;
  }

  function notifyConverting() {
    var now = Date.now();
    if (state.lastConvertToastAt && now - state.lastConvertToastAt < 3500) return;
    state.lastConvertToastAt = now;
    toast(t('convertingPhoto'));
  }

  async function processUpload(file, albumId) {
    var item = { id: ++state.uploadSeq, name: file.name, pct: 0, status: 'uploading', error: '' };
    state.uploads.push(item);
    renderTray();
    if (file.size > MAX_SIZE) {
      item.status = 'error';
      item.error = t('tooLargeFile', { name: file.name, size: (file.size / 1048576).toFixed(1) });
      renderTray();
      scheduleTrayCleanup();
      return false;
    }
    var uploadBlob = file;
    var uploadName = file.name || 'photo';
    var dims = null;
    if (isConvertiblePhoto(file)) {
      item.status = 'converting';
      renderTray();
      notifyConverting();
      try {
        var converted = await convertPhotoToJpeg(file);
        if (!converted || !converted.blob) throw new Error('Conversion returned no image');
        uploadBlob = converted.blob;
        uploadName = jpegFilename(file.name);
        dims = { width: converted.width, height: converted.height };
        item.name = uploadName;
      } catch (convErr) {
        // Never lose a photo: if a damaged HEIC/TIFF cannot be decoded, upload the original bytes with a gentle warning.
        uploadBlob = file;
        uploadName = file.name || 'photo';
        toast(t('convertFallback', { name: uploadName }), 'err');
      }
      item.status = 'uploading';
      renderTray();
    }
    if (uploadBlob.size > MAX_SIZE) {
      item.status = 'error';
      item.error = t('tooLargeFile', { name: uploadName, size: (uploadBlob.size / 1048576).toFixed(1) });
      renderTray();
      scheduleTrayCleanup();
      return false;
    }
    if (!dims && /^image\//i.test(uploadBlob.type || '')) {
      try { dims = await imageDims(uploadBlob); } catch (e) { dims = null; }
    }
    var fd = new FormData();
    fd.append('files', uploadBlob, uploadName);
    if (albumId != null) fd.append('albumId', String(albumId));
    fd.append('meta', JSON.stringify([{
      width: dims ? dims.width : null,
      height: dims ? dims.height : null,
      takenDate: dateFromTimestamp(file.lastModified)
    }]));
    try {
      var data = await xhrUpload('/api/photos/upload', fd, function (pct) {
        item.pct = pct;
        renderTray();
      });
      if (data.uploaded && data.uploaded.length) {
        item.pct = 100;
        item.status = 'done';
        var photo = data.uploaded[0];
        state.total += 1;
        if (photoMatchesView(photo)) {
          state.photos.unshift(photo);
          resortPhotos();
        }
        renderGallery();
        try { await loadAlbums(); } catch (e2) { /* counts refresh is best-effort */ }
        renderTray();
        scheduleTrayCleanup();
        return true;
      }
      item.status = 'error';
      item.error = (data.errors && data.errors[0] && data.errors[0].error) || t('uploadFailed');
    } catch (err) {
      item.status = 'error';
      item.error = err.message || String(err);
      if (err.status === 401) { showLogin(); }
    }
    renderTray();
    scheduleTrayCleanup();
    return false;
  }

  function queueFiles(fileList, albumIdArg, albumLabel) {
    var files = Array.prototype.slice.call(fileList || []);
    if (!files.length) return;
    var albumId;
    if (albumIdArg !== undefined) albumId = albumIdArg == null ? null : Number(albumIdArg);
    else albumId = (!state.query && state.view === 'album' && state.albumId != null) ? state.albumId : null;
    var done = 0;
    var okCount = 0;
    var errCount = 0;
    files.forEach(function (file) {
      state.uploadQueue = state.uploadQueue.then(function () {
        return processUpload(file, albumId).then(function (ok) {
          done++;
          if (ok) okCount++; else errCount++;
          if (done === files.length) {
            if (okCount) toast(albumLabel ? t('uploadBatchDoneAlbum', { n: fmtNum(okCount), album: albumLabel }) : t('uploadBatchDone', { n: fmtNum(okCount) }), 'ok');
            if (errCount) toast(errCount === 1 ? t('uploadBatchErrorsOne') : t('uploadBatchErrors', { n: fmtNum(errCount) }), 'err');
          }
        });
      }).catch(function () { /* keep the queue alive */ });
    });
  }

  function showDrop(on) {
    var el = $('#drop-overlay');
    if (!el) return;
    el.hidden = !on;
  }

  function hasFiles(e) {
    if (!e.dataTransfer) return false;
    var types = e.dataTransfer.types;
    if (!types) return false;
    for (var i = 0; i < types.length; i++) if (types[i] === 'Files') return true;
    return false;
  }

  // -------------------------------------------------------------------------
  // Sidebar (mobile)
  // -------------------------------------------------------------------------
  function openSidebar() {
    syncAppHeight();
    $('#sidebar').classList.add('open');
    $('#sidebar-backdrop').classList.add('open');
    updateMobileNav();
  }
  function closeSidebar() {
    var sb = $('#sidebar'), bd = $('#sidebar-backdrop');
    if (sb) sb.classList.remove('open');
    if (bd) bd.classList.remove('open');
    updateMobileNav();
  }

  // Keep the sticky sidebar exactly as tall as the viewport below the (possibly wrapped) topbar
  function syncTopbarHeight() {
    var tb = $('.topbar');
    if (!tb) return;
    var h = Math.max(0, Math.round(tb.getBoundingClientRect().height));
    if (h > 0) document.documentElement.style.setProperty('--topbar-h', h + 'px');
  }

  function safeAreaTopPx() {
    var probe = document.createElement('div');
    probe.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;padding-top:env(safe-area-inset-top);visibility:hidden;pointer-events:none;';
    document.body.appendChild(probe);
    var v = parseFloat(getComputedStyle(probe).paddingTop) || 0;
    if (probe.parentNode) probe.parentNode.removeChild(probe);
    return v;
  }

  // Real visible viewport height. iOS standalone PWAs (iOS 26+) can resolve 100dvh to the full
  // physical screen while the web view starts below the status bar — which pushed the bottom of the
  // sidebar (Settings + credit) off-screen on iPhone. Measure the actual viewport and expose it as
  // --app-h so the mobile drawer and footer always stay inside what the user can see.
  function syncAppHeight() {
    var vv = window.visualViewport;
    var candidates = [];
    if (vv && vv.height > 0) candidates.push(vv.height);
    if (window.innerHeight > 0) candidates.push(window.innerHeight);
    if (document.documentElement && document.documentElement.clientHeight > 0) candidates.push(document.documentElement.clientHeight);
    if (!candidates.length) return;
    var h = Math.round(Math.min.apply(Math, candidates));
    // Extra guard for the iOS standalone quirk where every viewport API reports the full screen
    // height even though the web view is inset below the status bar: physical screen minus the top safe area.
    if (window.screen && window.screen.height > 0) {
      var safeTop = 0;
      try { safeTop = safeAreaTopPx(); } catch (e) { safeTop = 0; }
      var fromScreen = Math.round(window.screen.height - safeTop);
      if (fromScreen > 0 && fromScreen < h) h = fromScreen;
    }
    if (h > 0) document.documentElement.style.setProperty('--app-h', h + 'px');
  }

  function setLayout(layout) {
    state.layout = layout === 'grid' ? 'grid' : 'masonry';
    try { localStorage.setItem(LAYOUT_KEY, state.layout); } catch (e) { /* ignore */ }
    $$('.seg-btn').forEach(function (b) { b.classList.toggle('active', b.getAttribute('data-layout') === state.layout); });
    var g = $('#gallery');
    if (g) g.className = 'gallery layout-' + state.layout;
  }

  // -------------------------------------------------------------------------
  // Event wiring
  // -------------------------------------------------------------------------
  function bindEvents() {
    // Login
    $('#login-form').addEventListener('submit', doLogin);

    // Wizard
    $('#w1-verify').addEventListener('click', wizardVerifyBot);
    $('#w1-token').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); wizardVerifyBot(); } });
    $('#w2-detect').addEventListener('click', wizardDetect);
    $('#w2-save').addEventListener('click', wizardSaveChannel);
    $('#w2-channel').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); wizardSaveChannel(); } });
    $('#w3-finish').addEventListener('click', wizardFinish);
    $('#w3-confirm').addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); wizardFinish(); } });

    // Search
    var searchTimer = null;
    var searchInput = $('#search-input');
    searchInput.addEventListener('focus', updateMobileNav);
    searchInput.addEventListener('blur', updateMobileNav);
    searchInput.addEventListener('input', function () {
      var val = searchInput.value;
      $('#search-clear').hidden = !val;
      clearTimeout(searchTimer);
      searchTimer = setTimeout(function () {
        state.query = val.trim();
        loadPhotos(true);
      }, 260);
    });
    $('#search-clear').addEventListener('click', function () {
      searchInput.value = '';
      $('#search-clear').hidden = true;
      state.query = '';
      loadPhotos(true);
      searchInput.focus();
    });

    // Layout toggle
    $$('.seg-btn').forEach(function (btn) {
      btn.addEventListener('click', function () { setLayout(btn.getAttribute('data-layout')); });
    });

    // Load more
    $('#load-more').addEventListener('click', function () { loadPhotos(false); });

    // Edit the album currently open
    $('#edit-album-btn').addEventListener('click', function () {
      var a = currentAlbum();
      if (a) openAlbumModal(a);
    });

    // Upload input — picking photos always opens the album prompt first
    $('#file-input').addEventListener('change', function () {
      var files = Array.prototype.slice.call(this.files || []);
      this.value = '';
      var pre = state.pendingUploadAlbumSet ? state.pendingUploadAlbumId : undefined;
      state.pendingUploadAlbumSet = false;
      if (files.length) openUploadPrompt(files, pre);
    });

    // Drag & drop
    var dragDepth = 0;
    window.addEventListener('dragenter', function (e) {
      if (!hasFiles(e) || $('#screen-app').hidden) return;
      e.preventDefault();
      dragDepth++;
      showDrop(true);
    });
    window.addEventListener('dragover', function (e) {
      if (!hasFiles(e) || $('#screen-app').hidden) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    });
    window.addEventListener('dragleave', function (e) {
      if (!hasFiles(e)) return;
      dragDepth = Math.max(0, dragDepth - 1);
      if (!dragDepth) showDrop(false);
    });
    window.addEventListener('drop', function (e) {
      if (!hasFiles(e) || $('#screen-app').hidden) return;
      e.preventDefault();
      dragDepth = 0;
      showDrop(false);
      state.pendingUploadAlbumSet = false;
      var dropped = Array.prototype.slice.call((e.dataTransfer && e.dataTransfer.files) || []);
      if (dropped.length) openUploadPrompt(dropped, defaultPromptAlbumId());
    });

    // Sidebar backdrop
    $('#sidebar-backdrop').addEventListener('click', closeSidebar);

    // Gallery: image fade-in + resilient retry (capture, because load/error do not bubble)
    $('#gallery').addEventListener('load', function (e) {
      var img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      var deckCard = img.closest ? img.closest('.deck-card') : null;
      if (deckCard) { deckCard.classList.add('is-loaded'); return; }
      markMediaLoaded(img);
    }, true);
    $('#gallery').addEventListener('error', function (e) {
      var img = e.target;
      if (!img || img.tagName !== 'IMG') return;
      var deckCard = img.closest ? img.closest('.deck-card') : null;
      if (deckCard) { deckCard.classList.add('is-error', 'is-broken'); return; }
      var card = img.closest ? img.closest('.card') : null;
      if (!card) return;
      var id = card.getAttribute('data-id');
      var media = img.closest ? img.closest('.card-media') : null;
      var attempt = Number(img.getAttribute('data-retry') || '0') + 1;
      if (attempt <= 2) {
        img.setAttribute('data-retry', String(attempt));
        // 1st retry: the thumbnail again with a cache-buster; 2nd retry: the original file
        // (in case the Telegram thumbnail is missing or several thumbs raced at once).
        var url = attempt === 1
          ? '/api/photos/' + id + '/file?thumb=2&r=' + attempt
          : '/api/photos/' + id + '/file?r=' + attempt;
        var delay = attempt === 1 ? 450 : 950;
        if (media) media.classList.add('is-loading');
        setTimeout(function () {
          if (!document.body.contains(img)) return;
          img.src = url;
        }, delay);
      } else {
        markMediaBroken(img, card);
      }
    }, true);

    // Month heading: inline label editor + pin toggle (delegated, headers are re-rendered)
    $('#gallery').addEventListener('click', function (e) {
      var el = e.target && e.target.closest ? e.target.closest('[data-action]') : null;
      if (!el) return;
      var action = el.getAttribute('data-action');
      if (action === 'edit-month-label') {
        e.preventDefault();
        e.stopPropagation();
        openMonthLabelEditor(el);
      } else if (action === 'save-month-label') {
        e.preventDefault();
        e.stopPropagation();
        saveMonthLabel(el.closest('.month-head'));
      } else if (action === 'cancel-month-label') {
        e.preventDefault();
        e.stopPropagation();
        closeMonthLabelEditor(el.closest('.month-head'));
      } else if (action === 'toggle-month-pin') {
        e.preventDefault();
        e.stopPropagation();
        toggleMonthPin(el);
      } else if (action === 'scroll-month') {
        e.preventDefault();
        e.stopPropagation();
        scrollToMonth(el.getAttribute('data-month'));
      } else if (action === 'back-all-albums') { state.deckTab = 'albums'; setView('all', null); return; } else if (action === 'deck-tab') {
        e.preventDefault();
        e.stopPropagation();
        state.deckTab = el.getAttribute('data-tab') === 'albums' ? 'albums' : 'months';
        renderGallery();
      } else if (action === 'open-album') {
        e.preventDefault();
        e.stopPropagation();
        setView('album', Number(el.getAttribute('data-album')));
      } else if (action === 'toggle-album-pin') {
        e.preventDefault();
        e.stopPropagation();
        toggleAlbumPin(el.getAttribute('data-album'), el);
      } else if (action === 'edit-album') {
        e.preventDefault();
        e.stopPropagation();
        var eaDeck = findAlbumById(el.getAttribute('data-album'));
        if (eaDeck) openAlbumModal(eaDeck);
      } else if (action === 'quick-move') {
        e.preventDefault();
        e.stopPropagation();
        var moveCard = el.closest('.card');
        if (moveCard) openMovePopover(Number(moveCard.getAttribute('data-id')), el);
      } else if (action === 'retry-image') {
        e.preventDefault();
        e.stopPropagation();
        retryCardImage(el);
      }
    });
    $('#gallery').addEventListener('keydown', function (e) {
      var tgt = e.target;
      if (!tgt || !tgt.classList || !tgt.classList.contains('month-label-input')) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        saveMonthLabel(tgt.closest('.month-head'));
      } else if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        closeMonthLabelEditor(tgt.closest('.month-head'));
      }
    });
    window.addEventListener('resize', function () { syncTopbarHeight(); syncAppHeight(); });
    window.addEventListener('orientationchange', function () { setTimeout(function () { syncTopbarHeight(); syncAppHeight(); }, 120); });
    if (window.visualViewport) window.visualViewport.addEventListener('resize', syncAppHeight);

    // Lightbox
    $('#lb-close').addEventListener('click', closeLightbox);
    $('#lb-prev').addEventListener('click', function () { lightboxNav(-1); });
    $('#lb-next').addEventListener('click', function () { lightboxNav(1); });
    $('#lb-fav').addEventListener('click', function () {
      var p = state.lightboxList[state.lightboxIndex];
      if (p) toggleFavorite(p.id);
    });
    $('#lb-zoom').addEventListener('click', toggleZoom);
    $('#lb-info-btn').addEventListener('click', function () { $('#lb-info').classList.toggle('open'); });
    $('#lb-info-close').addEventListener('click', function () { $('#lb-info').classList.remove('open'); });
    $('#lb-album').addEventListener('change', onLightboxAlbumChange);
    $('#lb-save').addEventListener('click', saveLightboxInfo);
    $('#lb-delete').addEventListener('click', deleteCurrentPhoto);
    $('#lb-del').addEventListener('click', deleteCurrentPhoto);
    bindLightboxSwipe();
    $('#lb-stage').addEventListener('click', function (e) {
      if (Date.now() < lbSwipe.suppressClickUntil) return;
      if (e.target === this) { closeLightbox(); return; }
      if (e.target && e.target.id === 'lb-img') toggleZoom();
    });
    $('#lb-img').addEventListener('error', function () {
      var p = state.lightboxList[state.lightboxIndex];
      if (!p) return;
      toast(t('imageLoadError'), 'err');
    });

    // Settings
    $('#set-test').addEventListener('click', testConnection);
    $('#set-password-form').addEventListener('submit', changePassword);
    $('#set-export').addEventListener('click', exportIndex);
    $('#set-import-btn').addEventListener('click', function () { $('#set-import-file').click(); });
    $('#set-import-file').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      importIndexFile(f);
    });

    // Upload modal
    $('#upload-choose').addEventListener('click', function () {
      var sel = $('#upload-album');
      var v = sel ? sel.value : '';
      state.pendingUploadAlbumSet = true;
      state.pendingUploadAlbumId = v ? Number(v) : null;
      $('#upload-modal').hidden = true;
      $('#file-input').click();
    });
    $('#upload-new-album').addEventListener('click', function () {
      state.afterAlbumSave = 'upload';
      $('#upload-modal').hidden = true;
      openAlbumModal(null);
    });

    // Album prompt after selecting photos
    var promptOptions = $('#upload-prompt .prompt-options');
    if (promptOptions) {
      promptOptions.addEventListener('click', function (e) {
        var card = e.target.closest ? e.target.closest('[data-prompt-mode]') : null;
        if (!card) return;
        var mode = card.getAttribute('data-prompt-mode');
        if (mode !== state.promptMode) setPromptMode(mode);
      });
      promptOptions.addEventListener('keydown', function (e) {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'SELECT' || tag === 'BUTTON') return;
        var card = e.target.closest ? e.target.closest('[data-prompt-mode]') : null;
        if (!card) return;
        e.preventDefault();
        setPromptMode(card.getAttribute('data-prompt-mode'));
      });
    }
    $('#prompt-emoji-row').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-prompt-emoji]') : null;
      if (b) setPromptIcon(b.getAttribute('data-prompt-emoji'));
    });
    $('#prompt-existing-album').addEventListener('change', updatePromptButton);
    $('#prompt-album-name').addEventListener('input', function () { hideError('#prompt-error'); });
    $('#prompt-album-name').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); confirmPromptUpload(); }
    });
    $('#prompt-upload').addEventListener('click', confirmPromptUpload);

    // Move popover
    $('#move-popover-close').addEventListener('click', closeMovePopover);
    window.addEventListener('resize', function () { if (!$('#move-popover').hidden) closeMovePopover(); });
    window.addEventListener('scroll', function (e) {
      var pop = $('#move-popover');
      if (!pop || pop.hidden) return;
      if (e.target && e.target.closest && e.target.closest('#move-popover')) return;
      closeMovePopover();
    }, true);

    // Album modal
    $('#album-save').addEventListener('click', saveAlbum);
    $('#album-delete').addEventListener('click', deleteAlbumFromModal);
    $('#album-emoji-row').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-emoji]') : null;
      if (!b) return;
      $('#album-icon').value = b.getAttribute('data-emoji');
    });
    $('#album-swatch-row').addEventListener('click', function (e) {
      var b = e.target.closest ? e.target.closest('[data-color]') : null;
      if (!b) return;
      state.albumColor = b.getAttribute('data-color');
      renderSwatchRow();
    });

    // Confirm modal
    $('#confirm-ok').addEventListener('click', function () { resolveConfirm(true); });
    $('#confirm-cancel').addEventListener('click', function () { resolveConfirm(false); });

    // Modal backdrops close on click outside the card
    ['settings-modal', 'album-modal', 'confirm-modal', 'upload-modal', 'upload-prompt'].forEach(function (id) {
      var m = document.getElementById(id);
      m.addEventListener('click', function (e) {
        if (e.target !== m) return;
        if (id === 'confirm-modal') resolveConfirm(false);
        else if (id === 'album-modal') closeAlbumModal();
        else if (id === 'upload-prompt') closeUploadPrompt();
        else m.hidden = true;
        if (id === 'settings-modal') updateMobileNav();
      });
    });

    // Global delegated clicks
    document.addEventListener('click', function (e) {
      var target = e.target;
      if (!target || !target.closest) return;

      var closeBtn = target.closest('[data-close-modal]');
      if (closeBtn) {
        var mid = closeBtn.getAttribute('data-close-modal');
        if (mid === 'album-modal') {
          closeAlbumModal();
        } else if (mid === 'upload-prompt') {
          closeUploadPrompt();
        } else {
          var mel = document.getElementById(mid);
          if (mel) mel.hidden = true;
        }
        if (mid === 'settings-modal') updateMobileNav();
        return;
      }

      var moveOpt = target.closest('#move-popover [data-move-album]');
      if (moveOpt) {
        e.preventDefault();
        var mv = moveOpt.getAttribute('data-move-album');
        var mpid = state.movePhotoId;
        $$('#move-popover-list .move-option').forEach(function (b) { b.disabled = true; });
        movePhotoToAlbum(mpid, mv === '' ? null : Number(mv), 'popover').then(function () { closeMovePopover(); });
        return;
      }
      if (!$('#move-popover').hidden) {
        if (target.closest('#move-popover')) return;
        closeMovePopover();
      }

      if (target.closest('#tray-clear')) {
        clearTimeout(state.trayTimer);
        state.uploads = [];
        renderTray();
        return;
      }

      var viewBtn = target.closest('[data-view]');
      if (viewBtn) {
        setView(viewBtn.getAttribute('data-view'), null);
        return;
      }

      var albumBtn = target.closest('[data-album-id]');
      if (albumBtn) {
        setView('album', Number(albumBtn.getAttribute('data-album-id')));
        return;
      }

      var actionEl = target.closest('[data-action]');
      if (!actionEl) return;
      var action = actionEl.getAttribute('data-action');

      if (action === 'toggle-theme') {
        applyTheme(state.theme === 'dark' ? 'light' : 'dark');
      } else if (action === 'toggle-lang') {
        applyLang(isFa() ? 'en' : 'fa');
      } else if (action === 'toggle-sidebar') {
        if ($('#sidebar').classList.contains('open')) closeSidebar(); else openSidebar();
      } else if (action === 'mobile-albums') {
        if ($('#sidebar').classList.contains('open')) closeSidebar(); else openSidebar();
      } else if (action === 'mobile-search') {
        window.scrollTo({ top: 0, behavior: 'smooth' });
        var mobileSearch = $('#search-input');
        if (mobileSearch) setTimeout(function () { mobileSearch.focus(); }, 160);
      } else if (action === 'open-upload') {
        openUploadModal();
      } else if (action === 'lock') {
        lockApp();
      } else if (action === 'open-settings') {
        openSettings();
      } else if (action === 'new-album') {
        openAlbumModal(null);
      } else if (action === 'edit-album') {
        var eaBtn = findAlbumById(actionEl.getAttribute('data-album'));
        if (eaBtn) openAlbumModal(eaBtn);
      } else if (action === 'toggle-fav') {
        var card = actionEl.closest('.card');
        if (card) toggleFavorite(Number(card.getAttribute('data-id')));
      } else if (action === 'open-photo') {
        var card2 = actionEl.closest('.card');
        if (card2) openLightbox(Number(card2.getAttribute('data-id')));
      }
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', function (e) {
      var lb = $('#lightbox');
      if (!lb.hidden) {
        var tag = (e.target && e.target.tagName) || '';
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
          if (e.key === 'Escape' && e.target.blur) e.target.blur();
          return;
        }
        if (e.key === 'Escape') closeLightbox();
        else if (e.key === 'ArrowLeft') lightboxNav(-1);
        else if (e.key === 'ArrowRight') lightboxNav(1);
        else if (e.key === 'f' || e.key === 'F') {
          var fp = state.lightboxList[state.lightboxIndex];
          if (fp) toggleFavorite(fp.id);
        }
        return;
      }
      if (e.key === 'Escape') {
        if (!$('#confirm-modal').hidden) resolveConfirm(false);
        else if (!$('#album-modal').hidden) closeAlbumModal();
        else if (!$('#upload-prompt').hidden) closeUploadPrompt();
        else if (!$('#upload-modal').hidden) $('#upload-modal').hidden = true;
        else if (!$('#settings-modal').hidden) { $('#settings-modal').hidden = true; updateMobileNav(); }
        else if (!$('#move-popover').hidden) closeMovePopover();
        else closeSidebar();
      }
    });

    // OS theme changes (only when the user has not picked one)
    try {
      var mq = window.matchMedia('(prefers-color-scheme: dark)');
      if (mq.addEventListener) {
        mq.addEventListener('change', function (ev) {
          var stored = null;
          try { stored = localStorage.getItem(THEME_KEY); } catch (er) { stored = null; }
          if (!stored) applyTheme(ev.matches ? 'dark' : 'light');
        });
      }
    } catch (e2) { /* ignore */ }

    // Service worker (PWA) — https or localhost only
    try {
      var host = location.hostname;
      var secure = location.protocol === 'https:' || host === 'localhost' || host === '127.0.0.1';
      if ('serviceWorker' in navigator && secure) {
        window.addEventListener('load', function () {
          navigator.serviceWorker.register('/sw.js').catch(function () { /* ignore */ });
        });
      }
    } catch (e3) { /* ignore */ }
  }

  function initPrefs() {
    var storedLang = null, storedTheme = null, storedLayout = null;
    try {
      storedLang = localStorage.getItem(LANG_KEY);
      storedTheme = localStorage.getItem(THEME_KEY);
      storedLayout = localStorage.getItem(LAYOUT_KEY);
    } catch (e) { /* ignore */ }
    var nav = (navigator.language || 'en').toLowerCase();
    state.lang = storedLang || (nav.indexOf('fa') === 0 ? 'fa' : 'en');
    state.layout = storedLayout === 'grid' ? 'grid' : 'masonry';
    var prefersDark = false;
    try { prefersDark = !!(window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches); } catch (e2) { prefersDark = false; }
    state.theme = storedTheme || (prefersDark ? 'dark' : 'light');
    applyTheme(state.theme);
    applyLang(state.lang);
  }

  // Expose a tiny debug handle (no secrets, read-only helpers)
  window.MoriAlbum = { state: state, refreshStatus: refreshStatus };

  function boot() {
    if (!location.pathname.endsWith('.html') && location.pathname !== '/' && location.pathname !== '') {
      // still boot on any route
    }
    initPrefs();
    bindEvents();
    refreshStatus();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
