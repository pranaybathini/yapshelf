YapShelf began with a small problem of my own. I wanted to save a chat to a file so that all my agents could use it. What I had worked out with one AI app was no help in the next one, because the second app knew nothing about the first.

I built something for that quite a while ago and never thought of open sourcing it until today. YapShelf is what it grew into.

## What people mean by a second brain

A second brain is a place outside your head where you keep what you learn, connected well enough that you can find it again. Most people build one in a notes app. You pick the app, decide on folders and tags, write notes and link them by hand. It works very well for people who enjoy that and keep doing it.

If you use AI apps a lot then much of your thinking is already written down somewhere else. You plan a project, fix a bug or compare two things you want to buy and all of it happens in a chat. The questions are there and so are the answers and the reasons. What is missing is a place that keeps those chats together and connects them.

## Start from what is already there

YapShelf is a browser extension that saves your chats from ChatGPT, Claude, Gemini, Grok, Perplexity, DeepSeek and Copilot to a library on your own computer. You can save the chat you have open, let new ones save themselves or [import your whole history](/blog/save-chatgpt-claude-gemini-chats/) from ChatGPT and Claude.

Once the chats are in, YapShelf compares them on your device and draws a line between the ones that belong together. You do not have to file anything first. On the first day you already have a graph of what you talk about.

![](shot:graph)

This is the part that would take the longest to build by hand. You can still add to it, because some connections only exist in your head. If a long run gave you the idea for an app then you can link those two chats yourself and the link stays in your library.

## Write next to it

Saved chats are what an AI told you. A note is where you write down what you think about it. Notes in YapShelf are written in Markdown with headings, lists, tables and to-dos and typing `[[` links a note to a chat, a diagram or another note. There is also a [drawing board](/blog/markdown-notes-next-to-ai-chats/) for the things that are easier to draw than to explain.

A note does not need a chat. If all you want is a quiet place to write then you can use it for that alone.

## Let your agents use it

This was the reason for the whole thing. YapShelf comes with a connector that lets AI apps read your library through the Model Context Protocol. In Claude Desktop you open one file and choose your folder. In Claude Code or Codex you run one command.

After that you can start a fresh chat and ask what you decided about storage in your app last month. The AI looks it up in your own library and follows the links to the note you wrote afterwards. It can also tidy for you, such as putting your baking chats in one group and every change it makes can be undone. The post about [giving Claude and Codex a memory](/blog/give-claude-and-codex-a-memory/) explains how to set it up.

## What it does not do

YapShelf has no account and no server so it cannot sync your library to your phone. It is made for Chrome on a computer because that is where these chats happen and it is also why there is so little to set up. I wrote more about that in [the easiest second brain is a Chrome extension](/blog/second-brain-chrome-extension/).

If most of your thinking already happens in AI chats then you may not need to build a second brain at all. You have been writing it for a while and it only needs a shelf.

You can [try the demo](/app/) in your browser before you install anything.
