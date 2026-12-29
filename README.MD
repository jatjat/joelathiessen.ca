# Joel Thiessen's Website

This repository contains a front-end for the [kaly2 project](https://github.com/jatjat/kaly2), my resume, and other content.

The website is implemented as a responsive single-page-app using Typescript, React, and Node.js. It was previously written in ES6+.

Todo: obtain better separation of concerns using Redux.

To build the production docker image, execute `docker build . -t joelathiessen.ca`

To run the website locally you need the Node version in `.nvmrc`, and kaly2 in the folder next to this one (or set `KALY2_DIR` to where it is), because the robot demo starts it with Bazel. Install the packages once:

```
npm ci
npm run install:site
```

Then start everything, and open `localhost:8080` in a browser. Changes to the page and the server show up by themselves:

```
npm start
```

To run the unit tests, or to use the whole website in Chrome like CI does:

```
npm test
npm run test:site
```
