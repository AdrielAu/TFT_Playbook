# TFT Playbook

A hand-drawn playbook for Teamfight Tactics. It shows which early boards to play with what you have, and which late-game comps they can grow into.

**Website:** https://adrielau.github.io/TFT_Playbook/

## Launch the editor

The editor runs only on your own computer. You need [Node.js](https://nodejs.org/) 24 and Git.

1. Get the code (first time only):

   ```sh
   git clone https://github.com/AdrielAu/TFT_Playbook.git
   cd TFT_Playbook
   npm ci
   ```

2. Start the editor:

   ```sh
   npm run editor
   ```

3. Open http://localhost:5174/ in your browser.

Press `Ctrl+C` in the terminal to stop it. After pulling new changes, run `npm ci` again.

Saving changes only the files on your computer. **Publish** commits the data files and pushes them to `main`, which updates the website. It works only from an up-to-date `main` branch with no other unpushed commits, and you need push access to the repo.
