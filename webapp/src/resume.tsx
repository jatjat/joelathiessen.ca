import React from "react";
import { Card, Container, Row, Col } from "react-bootstrap";
import { ReactPDF } from "./pdfViewer/reactPDF";
import { rotl33tStr } from "./util";

type Props = {
  resSrc: string;
};

type State = {};

export class Resume extends React.Component<Props, State> {
  static defaultProps = {
    // Resolve against the page so it also works under a path prefix
    resSrc: new URL(rotl33tStr("choyvp/erf.cqs"), document.baseURI).href
  };

  render() {
    return (
      <Container>
        <Row>
          <Col xs={12} lg={9}>
            <Card body className="mb-4">
              A viewable copy of my resume is included below{" "}
              <a
                id="resumeDownloadLink"
                href={this.props.resSrc}
                download="JoelThiessenResume.pdf"
              >
                (direct link)
              </a>
              .
            </Card>
            <Card body className="mb-4 bg-body-tertiary">
              <ReactPDF src={this.props.resSrc} />
            </Card>
          </Col>
        </Row>
      </Container>
    );
  }
}
