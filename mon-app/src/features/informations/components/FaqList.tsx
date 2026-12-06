import FaqItem from "./FaqItem";
import { useId } from "react";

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
    <section aria-labelledby={titreId}>
      <h2 id={titreId}>Questions fréquentes</h2>
      {questions.map((item) => (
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
