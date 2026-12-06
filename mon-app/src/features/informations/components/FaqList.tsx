import FaqItem from "./FaqItem";
import { faqData } from "../data/faqData";
function FaqList() {
  return (
    <section aria-labelledby="faq-title">
      <h2 id="faq-title">Questions fréquentes</h2>
      {faqData.map((item) => (
        <FaqItem
          key={item.id}
          question={item.question}
          reponse={item.reponse}
        />
      ))}
    </section>
  );
}
export default FaqList;
