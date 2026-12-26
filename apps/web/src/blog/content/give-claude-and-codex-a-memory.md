Every new chat starts empty. You may have spent an hour last week working out how your app should store its data but the AI you open today does not know that. Some apps remember a few facts about you and what they remember stays inside that one app.

If your chats are saved on your computer then you can turn this around. You keep the memory and any AI app that you connect can read it.

## How it works

YapShelf saves your chats from ChatGPT, Claude, Gemini and four more apps to a library on your own computer. It also comes with a connector for the [Model Context Protocol](https://modelcontextprotocol.io) or MCP for short, which is the standard way for AI apps to use tools and data from outside.

The connector is a small program that your AI app starts when it needs it. It reads the copy of your library in a folder you chose. It runs on your computer and does not open a network port.

This is what it looks like with the sample library. Pick a question and follow it.

![](drawing:questions)

## Set it up

First choose a folder. In YapShelf, open Settings, then **Backup folder** and pick a place such as `Documents/YapShelf`.

For **Claude Desktop**, download the connector file from the [MCP page](/mcp/#setup) and open it. Claude Desktop shows what it can do and asks for the folder.

For **Claude Code**, download `yapshelf-mcp.mjs` from the same page, keep it in your folder and run this in a terminal.

```sh
claude mcp add yapshelf -- node "/path/to/YapShelf/yapshelf-mcp.mjs" --library "/path/to/YapShelf"
```

For **Codex** the command is almost the same.

```sh
codex mcp add yapshelf -- node "/path/to/YapShelf/yapshelf-mcp.mjs" --library "/path/to/YapShelf"
```

You need Node.js 20 or newer for these two. The Connections page in YapShelf shows the commands with your own folder already filled in. Cursor and other apps take the same command in their settings and the [MCP guide](/docs/mcp/) has an example.

## What to ask

You can write the way you normally would. These are the kinds of questions it is good at.

- What did I talk about last week?
- What did we decide about offline maps in the trail app and why?
- Have I solved this error before?
- What is connected to my notes on the kitchen?
- Continue the trail app from where I left it.

For the last one the connector has a ready prompt called `continue_project`. It loads the goal of a project, its decisions and its open questions before the work starts.

## Why the links matter

A search finds the chat with the right words in it and stops there. The useful part is often one step away, such as the note you wrote afterwards or the decision that replaced the first one.

That is why the connector gives an AI app the connections as well. When it opens a chat it also sees what that chat is linked to and why. In the sample library a chat about marathon training is linked to one about an app that drains the battery on long runs. Ask whether your training matters for the app and the AI can follow that link, although the two chats hardly share a word.

![](drawing:search-or-follow)

## Let it tidy up

An AI app can also do some of the housekeeping. Ask it to put your baking chats in one group, to tag everything about the move or to link two chats that belong together. It can start a project, save a prompt you like and draw a diagram of how things fit together.

These changes happen right away. YapShelf lists each one on the Connections page with an Undo button beside it. When an AI app wants to add a note or a decision, it waits there until you approve it, because those are meant to be your words. No AI app can delete a chat or change what you wrote.

If you would rather have a connector that only reads, add `--read-only` to the end of the command.

## What leaves your computer

The connector itself sends nothing. The AI app you connect does read what it asks for and that becomes part of your chat with it and goes to the company behind the app. Connect the apps you would trust with those chats.

The [security page](/security/) says what an AI app can do with your library and what it can never do.
