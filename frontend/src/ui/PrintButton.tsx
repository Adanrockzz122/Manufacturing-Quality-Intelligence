import { Button } from "./Button";

export const PrintButton = () => (
  <Button
    onClick={() => {
      window.print();
    }}
  >
    Print
  </Button>
);
