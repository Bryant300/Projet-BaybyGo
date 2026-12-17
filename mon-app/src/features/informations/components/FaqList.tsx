import FaqItem from "./FaqItem";
import { useId } from "react";
import "./Faq.css";

type FaqListProps = {
  questions: {
    id: string;
    question: string;
    reponse: string;
  }[];
};

function FaqList({ questions }: FaqListProps) {
  const titreId = useId();

  return (
    <section className="faq" aria-labelledby={titreId}>
      <div className="faq-container">
        <h1 id={titreId}>Questions fréquentes</h1>

        <div className="faq-questions">
          {questions.map((item) => (
            <FaqItem
              key={item.id}
              question={item.question}
              reponse={item.reponse}
            />
          ))}
        </div>
      </div>
    </section>
  );
}

export default FaqList;
