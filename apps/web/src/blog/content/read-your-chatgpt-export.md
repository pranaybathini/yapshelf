Somewhere in your downloads there may be a `.zip` from ChatGPT that you asked for once and never opened again. It holds every chat you have had. The trouble is that it was made for keeping and hardly for reading.

Inside you find `chat.html`, which puts all your chats on one very long page and `conversations.json`, which has the same thing in a form for programs. A few hundred chats on one page are slow to scroll and there is no good way to find anything in them.

YapShelf reads the same file and gives you a library you can search, sort and connect.

## Get the file

In ChatGPT, open Settings, then Data controls and choose Export data. The file comes by email and the link in that email stops working after a while so download it when it arrives. Claude has the same thing under Settings, then Privacy.

You do not need to unpack it. YapShelf wants the whole `.zip`.

## Bring it in

Open your library, choose **Import a file** and pick the `.zip`. It is read in the background inside your browser and nothing is uploaded. When it is done you see how many chats are new, how many were already there and whether anything could not be read.

You can do this again in three months with a fresh export. Chats you already have are matched by their id. The newer copy wins and nothing appears twice. If a chat was changed in a way YapShelf cannot be sure about then it does not overwrite yours. It puts the chat under **Recovery**, shows both copies beside each other and lets you decide.

One thing is missing from an import. ChatGPT exports refer to the pictures in a chat and YapShelf leaves a note in their place. If the pictures matter then open that chat on ChatGPT and save it from the page, which keeps them.

## The first ten minutes

It is tempting to start tidying. Look around first, because a few years of chats usually have surprises in them.

Go to **Insights** and see how much there is. The number of words may be a good deal larger than you would have guessed. Then open the **Graph**, where chats about the same thing sit together in one colour. The big groups are the subjects you keep returning to and you may have forgotten about some of them.

![](shot:graph)

After that, search for something you know you asked. An error message or the name of a town works well. If the chat comes up then you know that the import worked and that you will find the next one too.

## Then let it sort itself

Under **Projects** there is a button called **Auto-organize**. It suggests groups of chats that share a subject and you tick the ones you like, rename them and file them all at once. Chats that you already filed stay where they are. There is a longer post about [organising a large library](/blog/organise-ai-chats/).

## Other files that work

Claude exports come in the same way. Session files from Claude Code, which end in `.jsonl`, can be imported too. A chat you kept as Markdown or plain text also works as long as the lines say who is speaking with something like "You" and "Assistant".

An export is a picture of one day. From here on you can save new chats as you have them, by hand or by themselves and the post on [saving chats](/blog/save-chatgpt-claude-gemini-chats/) shows both. That is how an old file turns into a second brain that stays up to date.
