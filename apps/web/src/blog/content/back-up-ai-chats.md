A second brain you can lose with one click is not much of a second brain. That is a real risk with any browser extension because Chrome deletes everything an extension has stored as soon as you remove it. Chrome does this for all of them and there is no undo.

So the first setting to look at in YapShelf is the backup folder. It takes about a minute.

## Choose a folder

Open **Settings**, find **Backup folder** and choose a place on your disk such as `Documents/YapShelf`. Chrome asks whether YapShelf may save changes there. If it offers **Allow on every visit** then take that one, otherwise it asks again after a restart.

From then on YapShelf writes a copy after every change. The folder has one file with your chats, notes, diagrams, projects, highlights and prompts and a second folder with the pictures. Home tells you when the copy has stopped updating so you do not find out the hard way.

## Bring it back

Say you removed the extension, got a new laptop or your browser profile broke. Install YapShelf again, open the library and choose **Bring back my library**. Pick the same folder and it reads everything in. It does this before it writes anything so an empty library never replaces a full copy.

Your theme and the switch for automatic saving are settings of the browser and start fresh.

## Lock a copy

The backup folder is plain text on purpose, because your AI apps read it from there. Anyone who can open the folder can read it too. For a copy that you want to keep on a USB stick or in the cloud there is **Encrypted copies**, further down in Settings.

You type a passphrase and get a file that cannot be opened without it. You can also let YapShelf write one such file every day into a folder of your choice. Keep the passphrase somewhere safe. There is no account behind it so nobody can reset it for you.

## Use the same library on two computers

There is no YapShelf cloud. If you already have a cloud drive on both of your computers then that is enough.

Make an empty folder in it, open **Encrypted copies** and choose **Share with another computer**. Do the same on the other one with the same folder and passphrase and tell each of them whether it is the first or the second. Both write their changes there about once a minute, locked with your passphrase. Your drive only ever sees scrambled files.

![](drawing:two-computers)

A few things are good to know. YapShelf has to be open on both computers and after you restart a browser you start the sharing again. Pictures stay on the computer where they were saved. A chat you delete on one side can come back from the other so stop sharing on both before you remove something private.

## A file now and then

If you would rather do it yourself then **Export backup** in Settings gives you one JSON file with everything in it and **Export everything** adds a readable Markdown file for each chat. YapShelf can remind you every two weeks or as often as you like.

Restoring a file adds to what you have. When the same chat is in both then the newer one stays. The [backup guide](/docs/backup-and-sync/) lists every file and what is in it.
