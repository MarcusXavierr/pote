import { m } from "../../paraglide/messages.js"
import { Button } from "../Button"
import { Notice } from "../Notice"

/** The foods could not be downloaded. The notice goes away on the second try, so move the focus of its button. */
export const FoodsFailed = ({ onTryAgain }: { onTryAgain: () => void }) => (
  <Notice
    isActionSmall
    action={
      <Button variant="raised" size="small" className="flex-none" onClick={onTryAgain}>
        {m.foods_try_again()}
      </Button>
    }
  >
    {m.foods_failed()}
  </Notice>
)
