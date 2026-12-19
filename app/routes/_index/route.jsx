import { redirect, Form, useActionData, useLoaderData } from "react-router";
import { login } from "../../shopify.server";
import { loginErrorMessage } from "./error.server";
import styles from "./styles.module.css";

export const loader = async ({ request }) => {
  const url = new URL(request.url);

  if (
    url.searchParams.get("shop") ||
    url.searchParams.get("host") ||
    url.searchParams.get("embedded") ||
    url.searchParams.get("id_token")
  ) {
    throw redirect(`/app?${url.searchParams.toString()}`);
  }

  return { showForm: Boolean(login) };
};

export const action = async ({ request }) => {
  const errors = loginErrorMessage(await login(request));

  return { errors };
};

export default function App() {
  const { showForm } = useLoaderData();
  const actionData = useActionData();
  const errors = actionData?.errors;

  return (
    <div className={styles.index}>
      <div className={styles.content}>
        <h1 className={styles.heading}>Product &amp; Collection Customization</h1>
        <p className={styles.text}>
          Build unlimited product option sets with swatches, conditional logic, custom pricing, file uploads, and live storefront previews.
        </p>
        {showForm && (
          <Form className={styles.form} method="post">
            <label className={styles.label}>
              <span>Shop domain</span>
              <input className={styles.input} type="text" name="shop" />
              <span>{errors?.shop ?? "e.g: my-shop-domain.myshopify.com"}</span>
            </label>
            <button className={styles.button} type="submit">
              Log in
            </button>
          </Form>
        )}
        <ul className={styles.list}>
          <li>
            <strong>Visual Option Set Editor</strong>. Configure 33 field types with live Desktop, Tablet, and Mobile storefront preview.
          </li>
          <li>
            <strong>Dynamic Product &amp; Collection Rules</strong>. Assign options across products and collections with predictable exclusions.
          </li>
          <li>
            <strong>Flexible Pricing &amp; Uploads</strong>. Support fixed, percentage, per-character, dimension area/volume pricing, and validated customer files.
          </li>
        </ul>
      </div>
    </div>
  );
}
