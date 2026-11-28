# create-zebric

Create a Zebric app:

```bash
npm create zebric@latest my-app
cd my-app
npm install
npm run validate
npm run dev
```

Omit the directory (or pass `.`) to use the current empty directory. The starter
includes `blueprint.toml`, a `package.json` pinning `@zebric/cli` with `dev`,
`validate`, and `audit` scripts, a README, and a `.gitignore`. Nonempty
directories, files, and symlink destinations are refused. Nothing is installed
automatically, and no AI credential is needed.

`zebric init [directory]` in [`@zebric/cli`](https://www.npmjs.com/package/@zebric/cli)
creates the same starter.
