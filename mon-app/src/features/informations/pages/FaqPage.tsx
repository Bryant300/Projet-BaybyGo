import FaqList from "../components/FaqList";
import { faqData } from "../data/faqData";

function FaqPage() {
  return (
    <div className="faq-page">
      <FaqList questions={faqData} />
    </div>
  );
}

export default FaqPage;
