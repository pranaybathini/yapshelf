YapShelf keeps things you may have told nobody but an AI. It is fair to ask where they go. The short answer is that they stay on your computer. There is no YapShelf server and no account. This post follows one chat from the page where you had it to the AI app that looks it up later.

![](drawing:chat-route)

## Your library lives in your browser

The extension stores everything in IndexedDB, which is the database that Chrome gives to each extension. Only the pages of the extension can open it. Websites cannot and the demo on this site cannot either because a browser keeps the storage of every origin apart.

Your library holds your chats and their pictures, your notes and diagrams, your projects and highlights and the links and groups you made. Chrome deletes all of that when you remove the extension. That is why it is a good idea to choose a [backup folder](/docs/backup-and-sync/#folder-sync) on the first day.

## Saving a chat reads one page

When you press Save, YapShelf reads the chat you have open and nothing else. On Claude it asks for the conversation the same way the page itself does, with the session you are already signed in with. On the other sites it reads the messages from the page.

It never downloads your history in bulk and it never reads cookies or tokens. If a reply is still being written or a message comes out empty then nothing is saved, because half a chat is worse than none. Automatic saving does the same thing for the chat you are looking at, once a reply has finished.

An export file from ChatGPT or Claude is read inside your browser as well. Chats you already have are matched and the newer copy wins. Importing twice does not leave you with doubles.

## Highlights remember where they came from

A highlight keeps the message it was made in and the exact words. When you save the chat again later, YapShelf looks for the message by its id, then for the exact words and then for the words without spacing and Markdown marks. If it finds none of them then the highlight stays with its quote and says that it has lost its place. It does not guess and point you at the wrong sentence.

## Connections are counted and not guessed by an AI

Two chats are connected when they share a project, a tag or enough words that are rare in the rest of your library. YapShelf counts those words on your own device and no AI is involved. A link in a note or on a shape in a diagram counts too and it works from both sides.

The links and groups you make yourself are kept apart from the ones it finds. Nothing automatic ever changes them.

## An AI app reads a copy

The backup folder has a second use. It holds a file with your library in it and a small connector on your computer reads that file when Claude, Codex or another app asks. Your AI app starts the connector itself and it talks to the app directly. It does not open a network port.

When an AI app adds something, the connector leaves it in the same folder and the extension checks it before it goes in. A note or a decision waits for your approval. Links, tags, groups and diagrams are made right away and each of them has an Undo under Connections. What the AI app reads does go to the company behind that app, which is worth remembering when you choose the apps you connect.

![](drawing:stays-here)

## Two computers without a server

You can share a library between two computers through a folder that your own cloud drive already syncs. The files in it are locked with a passphrase that only you know. YapShelf has to be open on both computers and pictures are not included. The [backup guide](/docs/backup-and-sync/#encrypted) has the steps.

## See for yourself

All of this can be checked because the code is [open](/open-source/). The [privacy policy](/privacy/) says the same in more formal words. The [demo](/app/) lets you look around with sample chats and keeps its own library in your browser, apart from the one in the extension.
