import Markdown from 'react-markdown';
import gfm from 'remark-gfm';
import styles from './ProductDescription.module.css';

export default function ProductDescription({text}:{text:string}) {
    return <div className={styles.copy}>
        <Markdown remarkPlugins={[gfm]} skipHtml unwrapDisallowed
            allowedElements={['p','strong','em','br','ul','ol','li','h1','h2','h3','h4','h5','h6','table','thead','tbody','tr','th','td','del','blockquote']}>
            {text}
        </Markdown>
    </div>;
}
