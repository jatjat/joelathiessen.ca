// There doesn't seem to be a simultaneous multipage PDF.js React component on NPM
// Originally from http://codepen.io/akfish/pen/LNWXrMs

import React from "react";
import { getDocument } from "./pdfjs";
import "../../css/pdfViewer.css";

const SCALE = 1.2;

type PageProps = {
  pdf: any;
  index: number;
};

type PageState = {
  width: number;
  height: number;
};

export class Page extends React.Component<PageProps, PageState> {
  private canvas = React.createRef<HTMLCanvasElement>();

  constructor(props) {
    super(props);
    this.state = {
      width: 0,
      height: 0
    };
  }
  componentDidMount() {
    this.props.pdf.getPage(this.props.index).then(this.renderPage.bind(this));
  }
  renderPage(page) {
    const viewport = page.getViewport({ scale: SCALE });
    const { width, height } = viewport;
    const canvas = this.canvas.current;
    // Screens with small pixels need more of them to look sharp
    const ratio = Math.max(window.devicePixelRatio, 1);

    canvas.width = width * ratio;
    canvas.height = height * ratio;
    canvas.style.width = width + "px";
    canvas.style.height = height + "px";

    page.render({
      canvas,
      viewport,
      transform: [ratio, 0, 0, ratio, 0, 0]
    });

    this.setState({
      width,
      height
    });
  }
  render() {
    let { width, height } = this.state;
    return (
      <div className="pdf-page" style={{ width, height }}>
        <canvas ref={this.canvas} />
      </div>
    );
  }
}

type ReactPDFProps = {
  src: string;
};

type ReactPDFState = {
  pdf: any;
};

export class ReactPDF extends React.Component<ReactPDFProps, ReactPDFState> {
  constructor(props) {
    super(props);
    this.state = {
      pdf: null
    };
  }
  componentDidMount() {
    getDocument({ url: this.props.src }).promise.then(pdf => {
      this.setState({
        pdf
      });
    });
  }
  render() {
    const { pdf } = this.state;
    const pages = Array.from({ length: pdf ? pdf.numPages : 0 }, (_, i) => (
      <Page pdf={pdf} index={i + 1} key={i} />
    ));

    return (
      <div className="pdf-context">
        <div className="pdf-viewer">{pages}</div>
      </div>
    );
  }
}
