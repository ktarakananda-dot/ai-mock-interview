# Machine Learning Interview Questions

Curated questions for ML Engineering interviews, organized by category.
Source: [andrewekhalel/MLQuestions](https://github.com/andrewekhalel/MLQuestions)

---

## ML Fundamentals

### 1. What's the trade-off between bias and variance?
**Answer:** If a model is too simple with very few parameters, it may have high bias and low variance. If a model has a large number of parameters, it will have high variance and low bias. The goal is to find the right balance without overfitting or underfitting the data.

### 2. What is gradient descent?
**Answer:** Gradient descent is an optimization algorithm used to find the values of parameters (coefficients) of a function (f) that minimizes a cost function (cost). It is best used when the parameters cannot be calculated analytically and must be searched for by an optimization algorithm.

### 3. Explain over- and under-fitting and how to combat them?
**Answer:** Underfitting occurs when a model's flexibility is not adequate to capture the underlying pattern in the training data. Overfitting occurs when the model is too flexible and "memorizes" the training data instead of learning the underlying pattern.
- **Combat underfitting:** Use a more complex model, add more features, reduce regularization.
- **Combat overfitting:** Use regularization (L1/L2), cross-validation, more training data, early stopping, dropout, simplify the model.

### 4. How do you combat the curse of dimensionality?
**Answer:** Techniques include:
- Feature selection (manual or via statistical methods)
- Principal Component Analysis (PCA)
- Multidimensional Scaling
- t-SNE / UMAP
- Locally linear embedding

### 5. What is regularization, why do we use it, and give examples?
**Answer:** Regularization discourages learning a more complex or flexible model to avoid overfitting.
- **L2 (Ridge):** Shrinks coefficients for less important predictors close to zero but never exactly zero.
- **L1 (Lasso):** Forces some coefficient estimates to be exactly zero, performing variable selection and yielding sparse models.

### 6. Explain Principal Component Analysis (PCA).
**Answer:** PCA is a dimensionality reduction technique that identifies the directions (principal components) in which the data varies the most and projects the data onto a lower-dimensional subspace along these directions. It works by computing the eigenvectors of the covariance matrix and selecting the top-k components.

### 7. Why is ReLU better than Sigmoid in Neural Networks?
**Answer:**
- **Computation Efficiency:** ReLU is a simple threshold, making forward/backward pass faster.
- **Reduced Vanishing Gradient:** Gradient of ReLU is 1 for positive values and 0 for negative values, while Sigmoid saturates quickly.
- **Sparsity:** Negative inputs cause fewer neurons to fire (sparse activation), making the network lighter.

### 8. Describe how convolution works in CNNs.
**Answer:** In a CNN, a kernel (filter) slides over the input image with a defined stride, performing element-wise multiplications and summing the results to produce a feature map. For RGB inputs (3+ channels), the sliding window becomes a sliding cube. The shape of the next layer is determined by kernel size, number of kernels, stride, padding, and dilation.

### 9. What is data normalization and why do we need it?
**Answer:** Data normalization rescales values to fit a specific range to assure better convergence during backpropagation. It typically involves subtracting the mean and dividing by the standard deviation. Without it, high-magnitude features would be weighted more in the cost function.

### 10. What is the difference between supervised and unsupervised learning?
**Answer:** Supervised learning uses labeled data to learn a mapping from inputs to outputs (e.g., classification, regression). Unsupervised learning finds patterns in unlabeled data (e.g., clustering, dimensionality reduction).

### 11. Explain cross-validation.
**Answer:** Cross-validation is a technique for assessing model performance by partitioning the data into training and validation sets multiple times. k-fold cross-validation splits data into k folds, trains on k-1 folds and validates on the remaining fold, repeating k times.

### 12. What is the bias-variance decomposition?
**Answer:** The expected error of a model can be decomposed into:
- **Bias:** Error from erroneous assumptions in the learning algorithm
- **Variance:** Error from sensitivity to small fluctuations in the training set
- **Irreducible error:** Noise inherent in the data
Total Error = Bias² + Variance + Irreducible Error

---

## Deep Learning

### 13. What is backpropagation?
**Answer:** Backpropagation is the algorithm used to train neural networks by computing the gradient of the loss function with respect to each weight using the chain rule. It propagates the error backward through the network, allowing gradient descent to update weights.

### 14. What is the vanishing gradient problem?
**Answer:** In deep networks, gradients can become extremely small as they are backpropagated through many layers, causing the early layers to learn very slowly or not at all. Solutions include ReLU activation, batch normalization, residual connections (ResNet), and LSTM/GRU architectures.

### 15. Explain batch normalization.
**Answer:** Batch normalization normalizes the inputs of each layer to have zero mean and unit variance, then applies learnable scale and shift parameters. It reduces internal covariate shift, allows higher learning rates, and acts as a regularizer.

### 16. What is dropout?
**Answer:** Dropout is a regularization technique where randomly selected neurons are "dropped out" (set to zero) during training. This prevents co-adaptation of neurons and forces the network to learn more robust features.

### 17. Explain the Transformer architecture.
**Answer:** The Transformer uses self-attention mechanisms instead of recurrence. Key components:
- **Self-attention:** Each token attends to all other tokens in the sequence
- **Multi-head attention:** Multiple attention heads capture different relationships
- **Positional encoding:** Adds position information since the model has no inherent sequence order
- **Feed-forward layers:** Process each position independently
- **Layer normalization & residual connections:** Enable deep training

---

## Natural Language Processing

### 18. What is word embedding?
**Answer:** Word embeddings are dense vector representations of words where semantically similar words have similar vectors. Examples include Word2Vec, GloVe, and learned embeddings in transformer models. They capture semantic and syntactic relationships.

### 19. Explain the attention mechanism.
**Answer:** Attention allows a model to focus on relevant parts of the input when producing output. It computes a weighted sum of values where weights are determined by the compatibility between a query and keys. This enables the model to handle long-range dependencies effectively.

### 20. What is RAG (Retrieval-Augmented Generation)?
**Answer:** RAG combines retrieval from a knowledge base with generative models. When answering a query, the system first retrieves relevant documents, then provides them as context to the generative model. This grounds the model's responses in factual information and reduces hallucinations.

### 21. What are different chunking strategies for RAG?
**Answer:**
- **Fixed-size chunking:** Split text into fixed-length chunks with overlap
- **Semantic chunking:** Split at natural boundaries (sentences, paragraphs)
- **Recursive chunking:** Apply different splitting strategies hierarchically
- **Document-based:** Use document structure (headings, sections)

### 22. Compare different indexing strategies: HNSW vs IVFFlat
**Answer:**
- **HNSW (Hierarchical Navigable Small World):** Builds a multi-layer graph structure. Fast search speed, high recall, but more memory-intensive. Better for high-dimensional data.
- **IVFFlat (Inverted File with Flat):** Partitions vectors into cells using k-means, searches only the nearest cells. Less memory, good for approximate search, but recall may be lower than HNSW.

---

## Computer Vision

### 23. How does convolution work for grayscale vs RGB?
**Answer:** For grayscale (single channel), a 2D kernel slides over the image. For RGB (3 channels), the kernel has depth equal to the number of input channels, resulting in a sliding cube. The output is computed by summing element-wise multiplications across all channels.

### 24. What is non-maximum suppression?
**Answer:** NMS is a technique to eliminate multiple detections of the same object. It sorts bounding boxes by confidence score, then removes boxes whose IoU (Intersection over Union) with the highest-scoring box exceeds a threshold. This is repeated until only one detection per object remains.

### 25. How does image registration work?
**Answer:** Image registration aligns two or more images of the same scene taken at different times, from different viewpoints, or by different sensors. Methods include feature-based (matching keypoints) and intensity-based (optimizing similarity metrics).

---

## ML System Design

### 26. How would you design a real-time ML inference system?
**Answer:** Key considerations:
- Model optimization (quantization, pruning, distillation)
- Caching frequently requested predictions
- Load balancing and auto-scaling
- Feature store for consistent feature computation
- Monitoring for data drift and model degradation
- A/B testing infrastructure

### 27. What is MLOps?
**Answer:** MLOps (Machine Learning Operations) is the practice of applying DevOps principles to ML workflows. It includes:
- Automated training pipelines
- Model versioning and registry
- Continuous integration/deployment for ML
- Monitoring and alerting
- Reproducibility and governance

### 28. Explain feature engineering.
**Answer:** Feature engineering is the process of transforming raw data into features that better represent the underlying problem to the model. Techniques include:
- Handling missing values
- Encoding categorical variables
- Scaling and normalization
- Creating interaction features
- Feature selection
- Domain-specific transformations

---

## Behavioral & General

### 29. Why RAG vs fine-tuning?
**Answer:**
- **RAG:** Better for incorporating new/updated information without retraining, more transparent (sources are retrievable), lower cost for large knowledge bases, but adds latency from retrieval.
- **Fine-tuning:** Better for adapting model behavior/style, improving performance on specific tasks, can work offline without external retrieval, but requires retraining for new information and risks catastrophic forgetting.

### 30. What are the disadvantages of RAG?
**Answer:**
- Retrieval latency adds to response time
- Quality depends heavily on retrieval accuracy
- Can still hallucinate if retrieved docs are irrelevant
- More complex infrastructure (retrieval + generation)
- Context window limits how many documents can be provided

### 31. Explain the trade-off between model size and inference cost.
**Answer:** Larger models generally have better accuracy but higher:
- **Compute cost:** More FLOPs per inference
- **Memory:** Requires more GPU/TPU memory
- **Latency:** Slower inference times
- **Energy consumption:** Higher operational cost
Techniques like distillation, quantization, and pruning help reduce size while preserving accuracy.
