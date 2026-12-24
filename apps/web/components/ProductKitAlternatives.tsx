import Link from "next/link";
import { Package } from "lucide-react";
import type { ProductFamilyKitVariant } from "@/lib/productReadyKits";
import styles from "./ProductReadyKits.module.css";

export function ProductKitAlternatives({ variants }: { variants: readonly ProductFamilyKitVariant[] }) {
  if (!variants.length) return null;
  return <section className={styles.section} aria-labelledby="product-kit-alternatives-title" data-product-kit-alternatives>
    <h3 id="product-kit-alternatives-title" className="product-copy-heading">
      <span className="product-copy-heading-icon" aria-hidden="true"><Package size={17} strokeWidth={2} /></span>
      <span>Комплекты с другим исполнением трубы</span>
    </h3>
    <p className={styles.note}>В этих комплектах используется другое исполнение трубы. Его параметры указаны ниже.</p>
    {variants.map(variant => <div key={variant.skuId}>
      <p className={styles.variant}><strong>{variant.name.replace(/([а-яё])L=/giu, "$1 L=")}</strong><span>Арт. {variant.article}</span></p>
      <ul className={styles.links}>
        {variant.kits.map(kit => <li key={kit.href}><Link href={kit.href} prefetch={false}>{kit.label}</Link></li>)}
      </ul>
    </div>)}
  </section>;
}
