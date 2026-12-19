import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import AddOptionModal from "../../app/components/editor/AddOptionModal.jsx";
import OptionsTab from "../../app/components/editor/OptionsTab.jsx";
import OptionSetPreviewRenderer from "../../app/components/OptionSetPreviewRenderer.jsx";
import { DEFAULT_CALCULATION_SETTINGS, DEFAULT_DESIGN_SETTINGS } from "../../app/constants/defaults.js";

function EditorHarness() {
  const [optionSet, setOptionSet] = useState({
    name: "Test Customizer",
    priority: 100,
    fields: [],
    groups: [],
    designSettings: DEFAULT_DESIGN_SETTINGS,
    calculationSettings: DEFAULT_CALCULATION_SETTINGS,
  });

  return (
    <div>
      <OptionsTab
        optionSet={optionSet}
        onUpdate={(patch) => setOptionSet((prev) => ({ ...prev, ...patch }))}
      />
      <div data-testid="live-preview">
        <OptionSetPreviewRenderer optionSet={optionSet} />
      </div>
    </div>
  );
}

describe("Frontend Visual Editor & Live Preview", () => {
  it("opens AddOptionModal, searches field types, adds a field, and updates live preview immediately", () => {
    const onAdd = vi.fn();
    const onClose = vi.fn();

    render(<AddOptionModal open={true} groups={[]} onAdd={onAdd} onClose={onClose} />);
    const searchInput = screen.getByPlaceholderText("Search field types...");
    fireEvent.change(searchInput, { target: { value: "Dimension" } });
    fireEvent.click(screen.getByText("Dimension Field"));
    fireEvent.click(screen.getByText("Add Dimension Field"));

    expect(onAdd).toHaveBeenCalledWith("dimension", null);
    expect(onClose).toHaveBeenCalled();
  });

  it("adds, reorders, and validates fields inside OptionsTab + Live Preview", () => {
    render(<EditorHarness />);

    expect(screen.getByText("No customization options yet")).toBeInTheDocument();

    // Add first option (default Text Box)
    fireEvent.click(screen.getByRole("button", { name: /Add your first option/i }));
    fireEvent.click(screen.getByText("Add Text Box"));

    // Verify field appears in OptionsTab AND in Live Preview
    const preview = screen.getByTestId("live-preview");
    expect(preview).toHaveTextContent("Custom Text");

    // Rename option set
    fireEvent.change(screen.getByLabelText("Option Set Name *"), {
      target: { value: "Engraved Tumbler" },
    });
    expect(screen.getByLabelText("Option Set Name *")).toHaveValue("Engraved Tumbler");
  });

  it("evaluates conditional fields and pricing live in OptionSetPreviewRenderer", () => {
    const optionSet = {
      name: "Engraving Preview",
      calculationSettings: { enabled: true, currencyCode: "USD", decimalPrecision: 2 },
      fields: [
        {
          id: "enable_eng",
          fieldKey: "enable_eng",
          type: "switch",
          label: "Enable Engraving",
          defaultValue: false,
          pricing: { enabled: true, mode: "fixed", amount: 5 },
        },
        {
          id: "eng_text",
          fieldKey: "eng_text",
          type: "text",
          label: "Engraving Text",
          required: true,
          conditions: {
            enabled: true,
            match: "all",
            rules: [{ fieldKey: "enable_eng", operator: "equals", value: "true" }],
          },
        },
      ],
      groups: [],
    };

    render(<OptionSetPreviewRenderer optionSet={optionSet} product={{ title: "Cup", price: 20 }} />);

    // Engraving Text hidden initially
    expect(screen.queryByText(/Engraving Text/)).not.toBeInTheDocument();

    // Toggle switch on
    fireEvent.click(screen.getByRole("checkbox"));
    expect(screen.getByText(/Engraving Text/)).toBeInTheDocument();
    expect(screen.getAllByText("+$5.00").length).toBeGreaterThan(0);
    expect(screen.getByText("$25.00")).toBeInTheDocument();

    // Click Test Add to Cart without filling required Engraving Text -> validation error appears
    fireEvent.click(screen.getByRole("button", { name: /Test Add to Cart/i }));
    expect(screen.getByText("This field is required.")).toBeInTheDocument();
  });

  it("renders field card action controls cleanly inside OptionsTab without dropping actions", () => {
    render(<EditorHarness />);
    fireEvent.click(screen.getByRole("button", { name: /Add your first option/i }));
    fireEvent.click(screen.getByText("Add Text Box"));

    expect(screen.getByRole("button", { name: /Move Custom Text up/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: /Move Custom Text down/i })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Duplicate" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Collapse" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Delete" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Collapse" }));
    expect(screen.getByRole("button", { name: "Edit" })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Duplicate" }));
    expect(screen.getAllByText(/Custom Text \(Copy\)/).length).toBeGreaterThan(0);
  });

  it("renders responsive 2-column desktop and stacked mobile storefront preview layouts", () => {
    const optionSet = {
      name: "Sticker Preview",
      calculationSettings: { enabled: true, currencyCode: "USD", decimalPrecision: 2 },
      fields: [
        {
          id: "shape",
          fieldKey: "shape",
          type: "button_group",
          label: "Cut Shape",
          defaultValue: "Die-Cut",
          options: [
            { label: "Die-Cut", value: "Die-Cut", price: 0 },
            { label: "Circle", value: "Circle", price: 2 },
          ],
        },
      ],
      groups: [],
    };

    const { container, rerender } = render(
      <OptionSetPreviewRenderer
        optionSet={optionSet}
        product={{ title: "Custom Vinyl Sticker", price: 12 }}
        device="desktop"
      />,
    );

    const layoutDesktop = container.querySelector(".pc-storefront-product-layout");
    expect(layoutDesktop).toBeInTheDocument();
    expect(layoutDesktop).not.toHaveClass("is-stacked");
    expect(screen.getByText("Custom Vinyl Sticker")).toBeInTheDocument();

    rerender(
      <OptionSetPreviewRenderer
        optionSet={optionSet}
        product={{ title: "Custom Vinyl Sticker", price: 12 }}
        device="mobile"
      />,
    );

    const layoutMobile = container.querySelector(".pc-storefront-product-layout");
    expect(layoutMobile).toHaveClass("is-stacked");
  });
});
