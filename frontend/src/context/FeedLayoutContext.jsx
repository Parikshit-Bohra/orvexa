import { createContext, useContext } from 'react';

const FeedLayoutContext = createContext({
  feedLayout: 'single',
  toggleFeedLayout: () => {},
  setFeedLayout: () => {},
});

export function FeedLayoutProvider({ children, feedLayout, toggleFeedLayout, setFeedLayout }) {
  return (
    <FeedLayoutContext.Provider value={{ feedLayout, toggleFeedLayout, setFeedLayout }}>
      {children}
    </FeedLayoutContext.Provider>
  );
}

export function useFeedLayout() {
  return useContext(FeedLayoutContext);
}

export default FeedLayoutContext;