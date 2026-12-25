# Contributing

Cardwand is a small personal project, so replies may take a while.

- **Bugs:** open an issue with what you did, what you expected, and what happened. Include your macOS and Node.js versions. Remove anything private from card text and screenshots.
- **Ideas:** open an issue before writing code. Cardwand is meant to stay small, local, and for one person.
- **Security problems:** don't post details in a public issue. Use "Report a vulnerability" in the repository's Security tab.

## Working on the code

```sh
npm install
PAPAN_DIR=/tmp/cardwand-test npm run dev   # uses a test data folder
npm run build                              # type check and build
npm test                                   # server tests
```

Before you open a pull request:

- Run the build and the tests.
- Read `DESIGN.md` if you changed the interface.
- Don't add a library or service without discussing it first.

Code comments and `DESIGN.md` are partly in Indonesian. English is welcome in new code. Numbers like `PAP-26` refer to cards on the author's own board, and `docs/04` to `docs/09` to notes that are not in this repository.
